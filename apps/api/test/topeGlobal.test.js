// El tope global de pedidos de IA por día (IA_TOPE_DIA): entre todos los dispositivos, guardado en la base.
const test = require('node:test');
const assert = require('node:assert');
const { ErrorIa } = require('../src/ia/proveedor');
const { leerConfigIa, TOPE_DIA_POR_DEFECTO } = require('../src/ia/config');
const { RESPUESTA_TOPE_GLOBAL, crearUsoDiario } = require('../src/uso');
const { DISPOSITIVO, OTRO_DISPOSITIVO, iaFalsa, usoEnMemoria, conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');

const milanesa = { nombre: 'Milanesa de carne', gramos: 150, kcal: 381, proteinas: 33.5, carbos: 12.3, grasas: 21.5, confianza: 0.6 };
const pedirTexto = (pedir, dispositivo) =>
  pedir('POST', '/comida/texto', {
    headers: { 'X-Dispositivo': dispositivo, 'Content-Type': 'application/json' },
    cuerpo: JSON.stringify({ texto: 'una milanesa' }),
  });
const pedirGrasa = (pedir, dispositivo, foto) =>
  pedir('POST', '/cuerpo/grasa', {
    headers: { 'X-Dispositivo': dispositivo, 'Content-Type': 'application/json' },
    cuerpo: JSON.stringify({ frente: foto, costado: foto }),
  });
// Un JPEG mínimo en base64 (alcanza con que empiece como uno).
const jpegBase64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]).toString('base64');

test('IA_TOPE_DIA: por defecto 1500, se puede cambiar y tiene que ser un entero positivo', () => {
  assert.strictEqual(TOPE_DIA_POR_DEFECTO, 1500);
  assert.strictEqual(leerConfigIa({}).topeDia, 1500);
  assert.strictEqual(leerConfigIa({ IA_PROVEEDOR: 'falso', IA_TOPE_DIA: '200' }).topeDia, 200);
  assert.throws(() => leerConfigIa({ IA_TOPE_DIA: '0' }), /IA_TOPE_DIA/);
  assert.throws(() => leerConfigIa({ IA_TOPE_DIA: 'mil' }), /IA_TOPE_DIA/);
});

test('al llegar al tope del día: 503 para todos, aunque cada dispositivo tenga cupo, y no se llama a la IA', async () => {
  const ia = iaFalsa({ texto: { items: [milanesa] } });
  const uso = usoEnMemoria();
  await conApp({ ia, uso, topeIaDia: 2 }, async (pedir) => {
    assert.strictEqual((await pedirTexto(pedir, DISPOSITIVO)).status, 200);
    assert.strictEqual((await pedirTexto(pedir, OTRO_DISPOSITIVO)).status, 200);
    const r = await pedirTexto(pedir, 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d');
    assert.strictEqual(r.status, 503);
    assert.deepStrictEqual(r.body, RESPUESTA_TOPE_GLOBAL);
  });
  assert.strictEqual(ia.llamadas.length, 2);
  // El dispositivo que chocó con el tope no pierde su uso del día.
  assert.strictEqual(uso.usados('a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', 'fotos'), 0);
});

test('un dispositivo sin cupo propio no gasta del tope global', async () => {
  const ia = iaFalsa({ texto: { items: [milanesa] } });
  const uso = usoEnMemoria();
  await conApp({ ia, uso, topeIaDia: 5, limitesDiarios: { fotos: 1, mensajes: 30, consejos: 2 } }, async (pedir) => {
    assert.strictEqual((await pedirTexto(pedir, DISPOSITIVO)).status, 200);
    assert.strictEqual((await pedirTexto(pedir, DISPOSITIVO)).status, 429);
  });
  assert.strictEqual(uso.global, 1);
});

test('si la IA falla (502) el pedido vuelve al tope; si rechaza (422) cuenta, porque se cobra', async () => {
  const uso = usoEnMemoria();
  await conApp({ ia: iaFalsa({ error: new Error('se cayó') }), uso, topeIaDia: 5 }, async (pedir) => {
    const original = console.error;
    console.error = () => {};
    try {
      assert.strictEqual((await pedirTexto(pedir, DISPOSITIVO)).status, 502);
    } finally {
      console.error = original;
    }
  });
  assert.strictEqual(uso.global, 0);

  await conApp({ ia: iaFalsa({ error: new ErrorIa('rechazo', 'no') }), uso, topeIaDia: 5 }, async (pedir) => {
    const original = console.error;
    console.error = () => {};
    try {
      assert.strictEqual((await pedirTexto(pedir, DISPOSITIVO)).status, 422);
    } finally {
      console.error = original;
    }
  });
  assert.strictEqual(uso.global, 1);
});

test('grasa: al llegar al tope responde 503 y devuelve los dos contadores del mes', async () => {
  const ia = iaFalsa({ grasa: { estado: 'ok', desde: 15, hasta: 18 } });
  const uso = usoEnMemoria();
  uso.global = 3;
  await conApp({ ia, uso, topeIaDia: 3 }, async (pedir) => {
    const r = await pedirGrasa(pedir, DISPOSITIVO, jpegBase64);
    assert.strictEqual(r.status, 503);
    assert.strictEqual(r.body.motivo, 'topeGlobal');
  });
  assert.strictEqual(ia.llamadas.length, 0);
  assert.strictEqual(uso.usados(DISPOSITIVO, 'grasa'), 0);
  assert.strictEqual(uso.usados(DISPOSITIVO, 'grasaRechazos'), 0);
});

test('en la base: suma hasta el tope, después no, y devolver libera uno', async () => {
  const { pool } = await poolDePrueba();
  const uso = crearUsoDiario(pool);
  assert.deepStrictEqual(await uso.consumirGlobal(2), { permitido: true });
  assert.deepStrictEqual(await uso.consumirGlobal(2), { permitido: true });
  assert.deepStrictEqual(await uso.consumirGlobal(2), { permitido: false });
  await uso.devolverGlobal();
  assert.deepStrictEqual(await uso.consumirGlobal(2), { permitido: true });
  const { rows } = await pool.query('SELECT pedidos_ia FROM uso_global');
  assert.deepStrictEqual(rows, [{ pedidos_ia: 2 }]);
});

test('en la base: devolver sin pedidos no baja de cero', async () => {
  const { pool } = await poolDePrueba();
  const uso = crearUsoDiario(pool);
  await uso.devolverGlobal();
  await uso.consumirGlobal(1);
  await uso.devolverGlobal();
  await uso.devolverGlobal();
  const { rows } = await pool.query('SELECT pedidos_ia FROM uso_global');
  assert.deepStrictEqual(rows, [{ pedidos_ia: 0 }]);
});
