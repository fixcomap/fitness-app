const test = require('node:test');
const assert = require('node:assert');
const { DISPOSITIVO, OTRO_DISPOSITIVO, usoEnMemoria, conApp } = require('./ayudas');

test('DELETE /usuario borra el uso de ese dispositivo y no el de otros', async () => {
  const uso = usoEnMemoria();
  await uso.consumir(DISPOSITIVO, 'fotos', 10);
  await uso.consumir(DISPOSITIVO, 'mensajes', 30);
  await uso.consumir(OTRO_DISPOSITIVO, 'mensajes', 30);

  await conApp({ uso }, async (pedir) => {
    const r = await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': DISPOSITIVO } });
    assert.strictEqual(r.status, 204);
    assert.strictEqual(r.body, null);
  });
  assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 0);
  assert.strictEqual(uso.usados(DISPOSITIVO, 'mensajes'), 0);
  assert.strictEqual(uso.usados(OTRO_DISPOSITIVO, 'mensajes'), 1);
});

test('DELETE /usuario sin nada guardado también responde 204', async () => {
  await conApp({ uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': DISPOSITIVO } });
    assert.strictEqual(r.status, 204);
  });
});

test('DELETE /usuario sin X-Dispositivo válido responde 400 y no borra nada', async () => {
  const uso = usoEnMemoria();
  await uso.consumir(DISPOSITIVO, 'fotos', 10);
  await conApp({ uso }, async (pedir) => {
    assert.strictEqual((await pedir('DELETE', '/usuario')).status, 400);
    assert.strictEqual((await pedir('DELETE', '/usuario', { headers: { 'X-Dispositivo': 'mi-celu' } })).status, 400);
  });
  assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 1);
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
