const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');
const { crearAuth } = require('../src/cuentas');
const { crearCopia, TOPES_COPIA } = require('../src/copia');
const { MENSAJES_COPIA: M } = require('../src/rutasCopia');
const { MENSAJES_CUENTAS } = require('../src/rutasCuentas');
const { NO_AUTORIZADO } = require('../src/cuentas/sesiones');

const CONFIG_CUENTAS = { activas: true, secreto: 'x'.repeat(32), mail: { proveedor: 'consola', topeDia: 90 } };
const CONFIG_COPIA = { activa: true, clave: crypto.randomBytes(32), claveVersion: 1 };
const PERFIL = { nombre: 'Ana', objetivo: 'ganar', actualizado: '2026-12-07T10:00:00.000Z' };

// Una cuenta con su sesión abierta. Devuelve { id, token }.
async function nuevaCuenta(db, auth, email) {
  const { rows } = await db.query('INSERT INTO cuentas (id, email) VALUES (gen_random_uuid(), $1) RETURNING id', [email]);
  const sesion = await auth.sesiones.abrir(rows[0].id);
  return { id: rows[0].id, token: sesion.token };
}

async function conCopia(prueba, { topes, sinCopia = false } = {}) {
  const { db, pool } = await poolDePrueba();
  const auth = crearAuth(pool, CONFIG_CUENTAS);
  const copia = sinCopia ? null : crearCopia(pool, CONFIG_COPIA, topes);
  const ana = await nuevaCuenta(db, auth, 'ana@mail.com');
  const beto = await nuevaCuenta(db, auth, 'beto@mail.com');
  await conApp({ pool, auth, copia }, (pedir) => {
    const como = (quien) => {
      const headers = { Authorization: `Bearer ${quien.token}` };
      return {
        get: (ruta) => pedir('GET', ruta, { headers }),
        put: (ruta, cuerpo) =>
          pedir('PUT', ruta, { headers: { ...headers, 'Content-Type': 'application/json' }, cuerpo: JSON.stringify(cuerpo) }),
        del: (ruta) => pedir('DELETE', ruta, { headers }),
      };
    };
    return prueba({ db, pedir, ana, beto, comoAna: como(ana), comoBeto: como(beto) });
  });
}

// Texto que gzip no achica: para probar los topes.
const alAzar = (bytes) => crypto.randomBytes(bytes).toString('base64');

test('subir una sección nueva (versión 0) y leerla', async () => {
  await conCopia(async ({ comoAna }) => {
    const subida = await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    assert.strictEqual(subida.status, 200);
    assert.strictEqual(subida.body.version, 1);
    assert.ok(subida.body.actualizada);

    const leida = await comoAna.get('/copia/perfil');
    assert.strictEqual(leida.status, 200);
    assert.deepStrictEqual(leida.body.datos, PERFIL);
    assert.strictEqual(leida.body.version, 1);
    assert.strictEqual(leida.body.seccion, 'perfil');
  });
});

test('la lista de secciones trae versión y tamaño, sin los datos', async () => {
  await conCopia(async ({ comoAna }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    await comoAna.put(`/copia/${encodeURIComponent('comidas:2026-12')}`, { version: 0, datos: [{ id: 'c1', kcal: 500 }] });
    const r = await comoAna.get('/copia');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body.secciones.map((s) => [s.seccion, s.version]), [['comidas:2026-12', 1], ['perfil', 1]]);
    assert.ok(r.body.secciones.every((s) => s.bytes > 0 && s.actualizada && !('datos' in s)));
    assert.strictEqual(r.body.bytes, r.body.secciones[0].bytes + r.body.secciones[1].bytes);
    assert.deepStrictEqual(r.body.topes, { seccion: TOPES_COPIA.seccion, cuenta: TOPES_COPIA.cuenta });
  });
});

test('en la base la copia está cifrada: ni el texto ni lo comprimido en claro', async () => {
  await conCopia(async ({ db, ana, comoAna }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    const { rows } = await db.query('SELECT datos, iv, clave_version, bytes FROM copia_secciones WHERE cuenta = $1', [ana.id]);
    const datos = Buffer.from(rows[0].datos);
    assert.ok(!datos.toString('latin1').includes('Ana'));
    // Lo comprimido con gzip empieza con 1f 8b: lo guardado no.
    assert.notDeepStrictEqual([...datos.subarray(0, 2)], [0x1f, 0x8b]);
    assert.strictEqual(Buffer.from(rows[0].iv).length, 12);
    assert.strictEqual(rows[0].clave_version, 1);
    assert.strictEqual(rows[0].bytes, datos.length);
  });
});

test('versión: guardar sobre la que hay sube en 1; sobre una vieja es 409 con la versión de ahora', async () => {
  await conCopia(async ({ comoAna }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    // Otro celu ya la creó: crearla de nuevo es conflicto.
    const otraVezNueva = await comoAna.put('/copia/perfil', { version: 0, datos: { nombre: 'pisado' } });
    assert.strictEqual(otraVezNueva.status, 409);
    assert.deepStrictEqual(otraVezNueva.body, { error: M.conflicto, motivo: 'version', version: 1 });

    const segunda = await comoAna.put('/copia/perfil', { version: 1, datos: { ...PERFIL, nombre: 'Ana María' } });
    assert.deepStrictEqual([segunda.status, segunda.body.version], [200, 2]);

    // El celu que se había quedado en la 1 no pisa la 2.
    const vieja = await comoAna.put('/copia/perfil', { version: 1, datos: { nombre: 'viejo' } });
    assert.deepStrictEqual([vieja.status, vieja.body.version], [409, 2]);
    // Una versión que no existe todavía tampoco.
    const adelantada = await comoAna.put('/copia/perfil', { version: 5, datos: { nombre: 'x' } });
    assert.deepStrictEqual([adelantada.status, adelantada.body.version], [409, 2]);
    // Una sección que no está, con versión mayor que 0: conflicto con versión 0.
    const noEsta = await comoAna.put('/copia/rutinas', { version: 3, datos: [] });
    assert.deepStrictEqual([noEsta.status, noEsta.body.version], [409, 0]);

    assert.strictEqual((await comoAna.get('/copia/perfil')).body.datos.nombre, 'Ana María');
  });
});

test('dos subidas a la vez sobre la misma versión: una gana y la otra es 409', async () => {
  await conCopia(async ({ comoAna }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    const [a, b] = await Promise.all([
      comoAna.put('/copia/perfil', { version: 1, datos: { nombre: 'A' } }),
      comoAna.put('/copia/perfil', { version: 1, datos: { nombre: 'B' } }),
    ]);
    assert.deepStrictEqual([a.status, b.status].sort(), [200, 409]);
    assert.strictEqual((await comoAna.get('/copia/perfil')).body.version, 2);
  });
});

test('aislamiento: con la sesión de una cuenta no se ve ni se pisa la copia de otra', async () => {
  await conCopia(async ({ comoAna, comoBeto }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });

    assert.deepStrictEqual((await comoBeto.get('/copia')).body.secciones, []);
    assert.strictEqual((await comoBeto.get('/copia/perfil')).status, 404);

    // Beto sube "su" perfil: es otra fila, no pisa la de Ana aunque use la misma sección y versión.
    const deBeto = await comoBeto.put('/copia/perfil', { version: 0, datos: { nombre: 'Beto' } });
    assert.deepStrictEqual([deBeto.status, deBeto.body.version], [200, 1]);
    await comoBeto.put('/copia/perfil', { version: 1, datos: { nombre: 'Beto 2' } });

    const deAna = await comoAna.get('/copia/perfil');
    assert.deepStrictEqual([deAna.body.datos, deAna.body.version], [PERFIL, 1]);
    assert.strictEqual((await comoBeto.get('/copia/perfil')).body.datos.nombre, 'Beto 2');
  });
});

test('aislamiento: una fila de otra cuenta copiada en la base no se puede descifrar', async () => {
  await conCopia(async ({ db, ana, beto, comoAna, comoBeto }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    await db.query(
      `INSERT INTO copia_secciones (cuenta, seccion, version, datos, iv, clave_version, bytes)
       SELECT $2, seccion, version, datos, iv, clave_version, bytes FROM copia_secciones WHERE cuenta = $1`,
      [ana.id, beto.id],
    );
    // Lo mismo con otro nombre de sección, en la misma cuenta.
    await db.query(
      `INSERT INTO copia_secciones (cuenta, seccion, version, datos, iv, clave_version, bytes)
       SELECT cuenta, 'config', version, datos, iv, clave_version, bytes FROM copia_secciones WHERE cuenta = $1`,
      [ana.id],
    );
    const original = console.error;
    console.error = () => {};
    try {
      const deBeto = await comoBeto.get('/copia/perfil');
      assert.deepStrictEqual([deBeto.status, deBeto.body], [500, { error: 'Error interno' }]);
      assert.strictEqual((await comoAna.get('/copia/config')).status, 500);
    } finally {
      console.error = original;
    }
    assert.deepStrictEqual((await comoAna.get('/copia/perfil')).body.datos, PERFIL);
  });
});

test('sin sesión o con una sesión inválida: 401, y la cuenta nunca sale del pedido', async () => {
  await conCopia(async ({ pedir, ana, comoBeto }) => {
    assert.deepStrictEqual((await pedir('GET', '/copia')).body, NO_AUTORIZADO);
    assert.strictEqual((await pedir('GET', '/copia', { headers: { Authorization: 'Bearer nada' } })).status, 401);
    const sinSesion = await pedir('PUT', '/copia/perfil', {
      headers: { 'Content-Type': 'application/json' },
      cuerpo: JSON.stringify({ version: 0, datos: PERFIL, cuenta: ana.id }),
    });
    assert.strictEqual(sinSesion.status, 401);
    // Mandar la cuenta de otro en el cuerpo no cambia nada: se guarda en la de la sesión.
    await comoBeto.put('/copia/perfil', { version: 0, datos: { nombre: 'Beto' }, cuenta: ana.id });
    assert.strictEqual((await comoBeto.get('/copia/perfil')).body.datos.nombre, 'Beto');
  });
});

test('secciones con nombre inválido y pedidos sin versión o sin datos: 400', async () => {
  await conCopia(async ({ comoAna }) => {
    for (const seccion of ['Perfil', 'comidas:2026-1', 'a'.repeat(31), 'per.fil', 'perfil%2Fx']) {
      const r = await comoAna.get(`/copia/${seccion}`);
      assert.deepStrictEqual([r.status, r.body], [400, { error: M.seccionInvalida }], seccion);
    }
    for (const cuerpo of [{ datos: PERFIL }, { version: -1, datos: PERFIL }, { version: 1.5, datos: PERFIL }, { version: '0', datos: PERFIL }, { version: 0 }, { version: 0, datos: null }]) {
      const r = await comoAna.put('/copia/perfil', cuerpo);
      assert.deepStrictEqual([r.status, r.body], [400, { error: M.pedidoInvalido }], JSON.stringify(cuerpo));
    }
  });
});

test('una sección de más de 10 kb se sube (el límite general no aplica)', async () => {
  await conCopia(async ({ comoAna }) => {
    const diario = Array.from({ length: 400 }, (_, i) => ({ id: `c${i}`, nombre: 'Milanesa con puré', kcal: 650 + i }));
    assert.ok(JSON.stringify(diario).length > 10_000);
    const r = await comoAna.put(`/copia/${encodeURIComponent('comidas:2026-11')}`, { version: 0, datos: diario });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual((await comoAna.get('/copia/comidas:2026-11')).body.datos, diario);
  });
});

test('topes: una sección o la cuenta entera de más, 413; lo que ya estaba queda igual', async () => {
  const topes = { seccion: 3000, cuenta: 4000, secciones: 3 };
  await conCopia(
    async ({ comoAna }) => {
      const grande = await comoAna.put('/copia/perfil', { version: 0, datos: alAzar(4000) });
      assert.deepStrictEqual([grande.status, grande.body], [413, { error: M.grande, motivo: 'seccion' }]);

      assert.strictEqual((await comoAna.put('/copia/rutinas', { version: 0, datos: alAzar(1500) })).status, 200);
      assert.strictEqual((await comoAna.put('/copia/entrenos', { version: 0, datos: alAzar(1500) })).status, 200);
      // Ya hay ~3 kb (gzip achica el base64 a ~1,5 kb cada una): otra pasa los 4 kb de la cuenta.
      const pasaCuenta = await comoAna.put('/copia/pesos', { version: 0, datos: alAzar(1500) });
      assert.deepStrictEqual([pasaCuenta.status, pasaCuenta.body.motivo], [413, 'cuenta']);
      // Agrandar una que ya está, también.
      const agrandar = await comoAna.put('/copia/rutinas', { version: 1, datos: alAzar(2800) });
      assert.deepStrictEqual([agrandar.status, agrandar.body.motivo], [413, 'cuenta']);
      // Achicarla sí se puede: el tope cuenta lo que queda, sin la versión anterior de esa sección.
      assert.strictEqual((await comoAna.put('/copia/rutinas', { version: 1, datos: alAzar(1200) })).status, 200);

      assert.strictEqual((await comoAna.put('/copia/agua', { version: 0, datos: [] })).status, 200);
      // Con 3 secciones no se puede crear una cuarta, por chiquita que sea.
      const muchas = await comoAna.put('/copia/medidas', { version: 0, datos: [] });
      assert.deepStrictEqual([muchas.status, muchas.body.motivo], [413, 'cuenta']);

      const lista = (await comoAna.get('/copia')).body.secciones.map((s) => [s.seccion, s.version]);
      assert.deepStrictEqual(lista, [['agua', 1], ['entrenos', 1], ['rutinas', 2]]);
    },
    { topes },
  );
});

test('tope de la cuenta con subidas simultáneas: no se pasa nunca', async () => {
  const topes = { seccion: 3000, cuenta: 4000, secciones: 300 };
  await conCopia(
    async ({ db, ana, comoAna }) => {
      // Cada una entra sola (~1,5 kb), pero las cinco juntas no entran en los 4 kb de la cuenta.
      const nombres = ['rutinas', 'entrenos', 'pesos', 'medidas', 'pasos'];
      const respuestas = await Promise.all(nombres.map((n) => comoAna.put(`/copia/${n}`, { version: 0, datos: alAzar(1500) })));
      const estados = respuestas.map((r) => r.status).sort();
      assert.deepStrictEqual(estados, [200, 200, 413, 413, 413]);
      assert.ok(respuestas.filter((r) => r.status === 413).every((r) => r.body.motivo === 'cuenta'));
      const { rows } = await db.query('SELECT coalesce(sum(bytes), 0)::int AS total FROM copia_secciones WHERE cuenta = $1', [ana.id]);
      assert.ok(rows[0].total <= topes.cuenta);
    },
    { topes },
  );
});

// Un pool que anota las consultas, para ver que el guardado bloquea la cuenta dentro de una transacción.
function poolQueAnota({ fallarEn = null } = {}) {
  const consultas = [];
  let soltadas = 0;
  const cliente = {
    query: async (sql) => {
      const texto = sql.replace(/\s+/g, ' ').trim();
      consultas.push(texto);
      if (fallarEn && texto.startsWith(fallarEn)) throw new Error('falla de prueba');
      if (texto.startsWith('SELECT id FROM cuentas')) return { rows: [{ id: 'c' }], rowCount: 1 };
      if (texto.startsWith('INSERT') || texto.startsWith('UPDATE')) return { rows: [{ version: 1, actualizada: new Date() }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    release: () => soltadas++,
  };
  return {
    pool: { query: cliente.query, connect: async () => cliente },
    consultas,
    soltadas: () => soltadas,
  };
}

test('guardar bloquea la fila de la cuenta (FOR UPDATE) antes de mirar el tope, en una transacción', async () => {
  const anota = poolQueAnota();
  const copia = crearCopia(anota.pool, CONFIG_COPIA);
  assert.strictEqual((await copia.guardar('c', 'perfil', 0, PERFIL)).resultado, 'ok');
  const resumen = anota.consultas.map((c) => c.split(' ').slice(0, 2).join(' '));
  assert.deepStrictEqual(resumen, ['BEGIN', 'SELECT id', 'SELECT seccion,', 'INSERT INTO', 'COMMIT']);
  assert.match(anota.consultas[1], /FROM cuentas WHERE id = \$1 FOR UPDATE$/);
  assert.strictEqual(anota.soltadas(), 1);

  // Si algo falla adentro, ROLLBACK y la conexión vuelve al pool.
  const falla = poolQueAnota({ fallarEn: 'INSERT' });
  await assert.rejects(crearCopia(falla.pool, CONFIG_COPIA).guardar('c', 'perfil', 0, PERFIL), /falla de prueba/);
  assert.strictEqual(falla.consultas.at(-1), 'ROLLBACK');
  assert.strictEqual(falla.soltadas(), 1);
});

test('DELETE /copia/:seccion la borra (solo de la cuenta de la sesión); 204 aunque no esté', async () => {
  await conCopia(async ({ comoAna, comoBeto }) => {
    const mes = encodeURIComponent('comidas:2026-01');
    await comoAna.put(`/copia/${mes}`, { version: 0, datos: [{ id: 'c1' }] });
    await comoBeto.put(`/copia/${mes}`, { version: 0, datos: [{ id: 'b1' }] });
    assert.strictEqual((await comoAna.del(`/copia/${mes}`)).status, 204);
    assert.strictEqual((await comoAna.get(`/copia/${mes}`)).status, 404);
    assert.strictEqual((await comoBeto.get(`/copia/${mes}`)).status, 200);
    assert.strictEqual((await comoAna.del(`/copia/${mes}`)).status, 204);
    // Se puede volver a crear desde la versión 0.
    assert.strictEqual((await comoAna.put(`/copia/${mes}`, { version: 0, datos: [] })).status, 200);
    assert.strictEqual((await comoAna.del('/copia/NO_VALE')).status, 400);
  });
});

test('borrar la cuenta borra su copia, y no la de otra', async () => {
  await conCopia(async ({ db, comoAna, comoBeto, beto }) => {
    await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL });
    await comoBeto.put('/copia/perfil', { version: 0, datos: { nombre: 'Beto' } });
    assert.strictEqual((await comoAna.del('/cuenta')).status, 204);
    const { rows } = await db.query('SELECT cuenta FROM copia_secciones');
    assert.deepStrictEqual(rows.map((r) => r.cuenta), [beto.id]);
    assert.strictEqual((await comoAna.get('/copia')).status, 401);
  });
});

test('copia apagada (sin COPIAS_CLAVE) o cuentas apagadas: 503, y el resto de la API sigue', async () => {
  await conCopia(
    async ({ comoAna, pedir }) => {
      const r = await comoAna.get('/copia');
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.apagada, motivo: 'copia' }]);
      assert.strictEqual((await comoAna.put('/copia/perfil', { version: 0, datos: PERFIL })).status, 503);
      // Las cuentas andan igual.
      assert.strictEqual((await comoAna.get('/cuenta')).status, 200);
      assert.strictEqual((await pedir('GET', '/vivo')).status, 200);
    },
    { sinCopia: true },
  );
  await conApp({ auth: null, copia: null }, async (pedir) => {
    const r = await pedir('GET', '/copia');
    assert.deepStrictEqual([r.status, r.body], [503, { error: MENSAJES_CUENTAS.apagadas }]);
  });
});
