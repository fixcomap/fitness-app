const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { poolDePrueba } = require('./base');
const {
  DIAS_SIN_USO,
  TOPE_DIAS,
  NO_AUTORIZADO,
  generarToken,
  hashToken,
  leerToken,
  limpiarNombreCelu,
  crearSesiones,
  exigirSesion,
} = require('../src/cuentas/sesiones');

const ANA = '11111111-1111-4111-8111-111111111111';
const BETO = '22222222-2222-4222-8222-222222222222';
const DIA_MS = 24 * 60 * 60 * 1000;

async function conCuentas() {
  const { db, pool } = await poolDePrueba();
  await db.query('INSERT INTO cuentas (id) VALUES ($1), ($2)', [ANA, BETO]);
  return { db, pool, sesiones: crearSesiones(pool) };
}

const fila = async (db, id) => (await db.query('SELECT * FROM sesiones WHERE id = $1', [id])).rows[0];

test('duran 90 días sin usarlas y como mucho un año', () => {
  assert.strictEqual(DIAS_SIN_USO, 90);
  assert.strictEqual(TOPE_DIAS, 365);
});

test('el token: 32 bytes al azar en base64url, y en la base solo su SHA-256', () => {
  const token = generarToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.notStrictEqual(generarToken(), token);
  assert.strictEqual(hashToken(token).length, 32);
  assert.deepStrictEqual(hashToken(token), hashToken(token));
});

test('leerToken: solo "Bearer <token>" con el formato correcto', () => {
  const token = generarToken();
  assert.strictEqual(leerToken(`Bearer ${token}`), token);
  assert.strictEqual(leerToken(`bearer  ${token} `), token);
  assert.strictEqual(leerToken(undefined), null);
  assert.strictEqual(leerToken(token), null);
  assert.strictEqual(leerToken(`Basic ${token}`), null);
  assert.strictEqual(leerToken(`Bearer ${token} otra-cosa`), null);
  assert.strictEqual(leerToken('Bearer corto'), null);
  assert.strictEqual(leerToken(`Bearer ${token.slice(0, 42)}'`), null);
});

test('el nombre del celu se recorta y se limpia', () => {
  assert.strictEqual(limpiarNombreCelu('  iPhone de Ana '), 'iPhone de Ana');
  assert.strictEqual(limpiarNombreCelu('a\u0000b\nc'), 'abc');
  assert.strictEqual(limpiarNombreCelu('x'.repeat(100)).length, 60);
  assert.strictEqual(limpiarNombreCelu('   '), null);
  assert.strictEqual(limpiarNombreCelu(42), null);
});

test('abrir: guarda el hash y no el token, con 90 días y tope de un año', async () => {
  const { db, sesiones } = await conCuentas();
  const { token, id } = await sesiones.abrir(ANA, 'Moto de Ana');
  const s = await fila(db, id);
  assert.strictEqual(s.cuenta, ANA);
  assert.deepStrictEqual(Buffer.from(s.token_hash), hashToken(token));
  assert.ok(!JSON.stringify(s).includes(token));
  assert.strictEqual(s.nombre_celu, 'Moto de Ana');
  const dias = (fecha) => Math.round((fecha - s.creada) / DIA_MS);
  assert.strictEqual(dias(s.vence), 90);
  assert.strictEqual(dias(s.vence_max), 365);
});

test('validar: devuelve la cuenta del token, y null con un token que no existe', async () => {
  const { sesiones } = await conCuentas();
  const { token, id } = await sesiones.abrir(ANA);
  assert.deepStrictEqual(await sesiones.validar(token), { id, cuenta: ANA });
  assert.strictEqual(await sesiones.validar(generarToken()), null);
});

test('validar: vencida (por no usarla o por el tope) ya no sirve', async () => {
  const { db, sesiones } = await conCuentas();
  const sinUso = await sesiones.abrir(ANA);
  const viejo = await sesiones.abrir(ANA);
  await db.query(`UPDATE sesiones SET vence = now() - interval '1 second' WHERE id = $1`, [sinUso.id]);
  await db.query(`UPDATE sesiones SET vence_max = now() - interval '1 second' WHERE id = $1`, [viejo.id]);
  assert.strictEqual(await sesiones.validar(sinUso.token), null);
  assert.strictEqual(await sesiones.validar(viejo.token), null);
});

test('validar: si no se usó en el último día, se estira 90 días desde ahora, sin pasar el tope', async () => {
  const { db, sesiones } = await conCuentas();
  const { token, id } = await sesiones.abrir(ANA);
  await db.query(
    `UPDATE sesiones SET usada = now() - interval '30 days', vence = now() + interval '60 days',
     vence_max = now() + interval '200 days' WHERE id = $1`,
    [id],
  );
  await sesiones.validar(token);
  let s = await fila(db, id);
  assert.ok(Date.now() - s.usada < 60_000);
  assert.strictEqual(Math.round((s.vence - Date.now()) / DIA_MS), 90);

  // Cerca del tope: no lo pasa.
  await db.query(
    `UPDATE sesiones SET usada = now() - interval '2 days', vence_max = now() + interval '10 days' WHERE id = $1`,
    [id],
  );
  await sesiones.validar(token);
  s = await fila(db, id);
  assert.deepStrictEqual(s.vence, s.vence_max);
});

test('validar: usada hace menos de un día, no escribe', async () => {
  const { pool } = await conCuentas();
  const consultas = [];
  const sesiones = crearSesiones({ query: (sql, p) => (consultas.push(sql), pool.query(sql, p)) });
  const { token } = await sesiones.abrir(ANA);
  consultas.length = 0;
  await sesiones.validar(token);
  await sesiones.validar(token);
  assert.ok(consultas.every((sql) => sql.trim().startsWith('SELECT')));
});

test('cerrar: corta esa sesión y no otras; con otra cuenta no cierra nada', async () => {
  const { sesiones } = await conCuentas();
  const una = await sesiones.abrir(ANA);
  const otra = await sesiones.abrir(ANA);
  const deBeto = await sesiones.abrir(BETO);
  await sesiones.cerrar(BETO, una.id);
  assert.ok(await sesiones.validar(una.token));
  await sesiones.cerrar(ANA, una.id);
  assert.strictEqual(await sesiones.validar(una.token), null);
  assert.ok(await sesiones.validar(otra.token));
  assert.ok(await sesiones.validar(deBeto.token));
});

test('cerrarTodas: todas las de la cuenta, ninguna de otra', async () => {
  const { sesiones } = await conCuentas();
  const a1 = await sesiones.abrir(ANA);
  const a2 = await sesiones.abrir(ANA);
  const b = await sesiones.abrir(BETO);
  assert.strictEqual(await sesiones.cerrarTodas(ANA), 2);
  assert.strictEqual(await sesiones.validar(a1.token), null);
  assert.strictEqual(await sesiones.validar(a2.token), null);
  assert.ok(await sesiones.validar(b.token));
});

test('exigirSesion: deja la cuenta de la sesión y corta con 401 sin token o con uno inválido', async () => {
  const { sesiones } = await conCuentas();
  const { token, id } = await sesiones.abrir(ANA);
  const app = express();
  app.get('/yo', exigirSesion(sesiones), (req, res) => res.json({ cuenta: req.cuenta, sesion: req.sesion }));
  const servidor = app.listen(0);
  try {
    const url = `http://127.0.0.1:${servidor.address().port}/yo`;
    const pedir = async (headers) => {
      const r = await fetch(url, { headers });
      return { status: r.status, body: await r.json() };
    };
    assert.deepStrictEqual(await pedir({ Authorization: `Bearer ${token}` }), { status: 200, body: { cuenta: ANA, sesion: id } });
    assert.deepStrictEqual(await pedir({}), { status: 401, body: NO_AUTORIZADO });
    assert.deepStrictEqual(await pedir({ Authorization: `Bearer ${generarToken()}` }), { status: 401, body: NO_AUTORIZADO });
    assert.deepStrictEqual(await pedir({ Authorization: 'Bearer basura' }), { status: 401, body: NO_AUTORIZADO });
    // La cuenta sale solo de la sesión: mandar otra en la URL o en headers no cambia nada.
    const r = await fetch(`${url}?cuenta=${BETO}`, { headers: { Authorization: `Bearer ${token}`, 'X-Cuenta': BETO } });
    assert.strictEqual((await r.json()).cuenta, ANA);
  } finally {
    servidor.close();
  }
});
