const test = require('node:test');
const assert = require('node:assert');
const { HOY, INICIO_MES, crearUsoDiario } = require('../src/uso');
const { DISPOSITIVO, OTRO_DISPOSITIVO, iaFalsa, usoEnMemoria, conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');

// Una fila de uso_diario con la fecha dada como expresión SQL (relativa a hoy en Argentina).
async function usoEl(pool, usuario, fecha, columnas) {
  await pool.query('INSERT INTO usuarios (id) VALUES ($1) ON CONFLICT DO NOTHING', [usuario]);
  const nombres = Object.keys(columnas);
  const valores = nombres.map((_, i) => `$${i + 2}`).join(', ');
  await pool.query(`INSERT INTO uso_diario (usuario, fecha, ${nombres.join(', ')}) VALUES ($1, ${fecha}, ${valores})`, [
    usuario,
    ...Object.values(columnas),
  ]);
}

async function filas(pool, usuario) {
  const { rows } = await pool.query(
    `SELECT fecha = ${HOY} AS hoy, fotos, mensajes, consejos, reportes, grasa, grasa_rechazos
     FROM uso_diario WHERE usuario = $1 ORDER BY fecha DESC`,
    [usuario],
  );
  return rows;
}

async function existe(pool, usuario) {
  return (await pool.query('SELECT 1 FROM usuarios WHERE id = $1', [usuario])).rows.length > 0;
}

test('borrar conserva los contadores de hoy, borra los de días anteriores y no toca a otros dispositivos', async () => {
  const { pool } = await poolDePrueba();
  await usoEl(pool, DISPOSITIVO, HOY, { fotos: 3, mensajes: 30, consejos: 2, reportes: 1 });
  await usoEl(pool, DISPOSITIVO, `${INICIO_MES} - 5`, { fotos: 9, mensajes: 9, grasa: 2 });
  await usoEl(pool, OTRO_DISPOSITIVO, `${INICIO_MES} - 5`, { mensajes: 4 });

  await crearUsoDiario(pool).borrar(DISPOSITIVO);

  assert.deepStrictEqual(await filas(pool, DISPOSITIVO), [
    { hoy: true, fotos: 3, mensajes: 30, consejos: 2, reportes: 1, grasa: 0, grasa_rechazos: 0 },
  ]);
  assert.strictEqual((await filas(pool, OTRO_DISPOSITIVO)).length, 1);
});

test('borrar conserva lo de este mes que es por mes (grasa) y pone en cero lo diario de días anteriores', async () => {
  const { pool } = await poolDePrueba();
  // Un día anterior de este mes, si hoy no es el primero; si lo es, ese caso no existe y alcanza con hoy.
  const { rows } = await pool.query(`SELECT ${HOY} > ${INICIO_MES} AS hay`);
  const hayDiaAnterior = rows[0].hay;
  await usoEl(pool, DISPOSITIVO, hayDiaAnterior ? INICIO_MES : HOY, { fotos: 5, mensajes: 7, grasa: 1, grasa_rechazos: 2 });

  await crearUsoDiario(pool).borrar(DISPOSITIVO);

  const [fila] = await filas(pool, DISPOSITIVO);
  assert.strictEqual(fila.grasa, 1);
  assert.strictEqual(fila.grasa_rechazos, 2);
  assert.strictEqual(fila.fotos, hayDiaAnterior ? 0 : 5);
  assert.strictEqual(fila.mensajes, hayDiaAnterior ? 0 : 7);
});

test('borrar sin nada vigente borra el dispositivo entero', async () => {
  const { pool } = await poolDePrueba();
  await usoEl(pool, DISPOSITIVO, `${INICIO_MES} - 1`, { fotos: 2, grasa: 1 });
  await crearUsoDiario(pool).borrar(DISPOSITIVO);
  assert.deepStrictEqual(await filas(pool, DISPOSITIVO), []);
  assert.strictEqual(await existe(pool, DISPOSITIVO), false);
});

test('borrar un dispositivo que no existe no falla', async () => {
  const { pool } = await poolDePrueba();
  await crearUsoDiario(pool).borrar(DISPOSITIVO);
  assert.strictEqual(await existe(pool, DISPOSITIVO), false);
});

test('DELETE /usuario no reinicia el límite del día: después de borrar sigue en 429', async () => {
  const { pool } = await poolDePrueba();
  const pan = { nombre: 'Pan', gramos: 50, kcal: 130, proteinas: 4, carbos: 25, grasas: 1, confianza: 0.8 };
  const ia = iaFalsa({ texto: { items: [pan] } });
  const headers = { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'application/json' };
  const cuerpo = JSON.stringify({ texto: 'pan' });
  await conApp({ ia, uso: crearUsoDiario(pool), limitesDiarios: { fotos: 1, mensajes: 30, consejos: 2 } }, async (pedir) => {
    assert.strictEqual((await pedir('POST', '/comida/texto', { headers, cuerpo })).status, 200);
    assert.strictEqual((await pedir('POST', '/comida/texto', { headers, cuerpo })).status, 429);
    assert.strictEqual((await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': DISPOSITIVO } })).status, 204);
    assert.strictEqual((await pedir('POST', '/comida/texto', { headers, cuerpo })).status, 429);
  });
  assert.strictEqual(ia.llamadas.length, 1);
});

test('DELETE /usuario sin nada guardado también responde 204', async () => {
  await conApp({ uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': DISPOSITIVO } });
    assert.strictEqual(r.status, 204);
  });
});

test('DELETE /usuario sin X-Dispositivo válido responde 400 y no llama a borrar', async () => {
  let borrados = 0;
  const uso = { ...usoEnMemoria(), borrar: async () => (borrados += 1) };
  await conApp({ uso }, async (pedir) => {
    assert.strictEqual((await pedir('DELETE', '/usuario')).status, 400);
    assert.strictEqual((await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': 'mi-celu' } })).status, 400);
  });
  assert.strictEqual(borrados, 0);
});

test('si la base falla, DELETE /usuario responde 500 sin detalles', async () => {
  const uso = {
    ...usoEnMemoria(),
    borrar: async () => {
      throw new Error('sin conexión');
    },
  };
  const original = console.error;
  console.error = () => {};
  try {
    await conApp({ uso }, async (pedir) => {
      const r = await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': DISPOSITIVO } });
      assert.strictEqual(r.status, 500);
      assert.deepStrictEqual(r.body, { error: 'Error interno' });
    });
  } finally {
    console.error = original;
  }
});
