const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { cifrar, descifrar } = require('../src/copia/cifrado');
const { leerConfigCopia, CLAVE_VERSION } = require('../src/copia/config');

const CLAVE = crypto.randomBytes(32);
const ANA = { cuenta: '11111111-1111-4111-8111-111111111111', seccion: 'perfil' };
const DATOS = { nombre: 'Ana', peso: 61.5, metas: [1, 2, 3], nota: 'ñandú ✓' };

test('cifrar y descifrar devuelve lo mismo', () => {
  const cifrado = cifrar(CLAVE, ANA, DATOS);
  assert.strictEqual(cifrado.iv.length, 12);
  assert.deepStrictEqual(descifrar(CLAVE, ANA, cifrado), DATOS);
});

test('lo cifrado no contiene el texto en claro, y cada vez sale distinto (IV al azar)', () => {
  const una = cifrar(CLAVE, ANA, DATOS);
  const otra = cifrar(CLAVE, ANA, DATOS);
  assert.ok(!una.datos.toString('latin1').includes('Ana'));
  assert.notDeepStrictEqual(una.iv, otra.iv);
  assert.notDeepStrictEqual(una.datos, otra.datos);
});

test('se comprime: un diario repetitivo ocupa mucho menos cifrado que en JSON', () => {
  const diario = Array.from({ length: 500 }, (_, i) => ({ id: `c${i}`, comida: 'almuerzo', kcal: 650, nombre: 'Milanesa con puré' }));
  const { datos } = cifrar(CLAVE, ANA, diario);
  assert.ok(datos.length < JSON.stringify(diario).length / 5);
});

test('no se descifra con otra cuenta, otra sección u otra clave', () => {
  const cifrado = cifrar(CLAVE, ANA, DATOS);
  assert.throws(() => descifrar(CLAVE, { ...ANA, cuenta: '22222222-2222-4222-8222-222222222222' }, cifrado));
  assert.throws(() => descifrar(CLAVE, { ...ANA, seccion: 'config' }, cifrado));
  assert.throws(() => descifrar(crypto.randomBytes(32), ANA, cifrado));
});

test('si cambia un solo byte, el descifrado falla', () => {
  const cifrado = cifrar(CLAVE, ANA, DATOS);
  for (const i of [0, cifrado.datos.length - 1]) {
    const datos = Buffer.from(cifrado.datos);
    datos[i] ^= 1;
    assert.throws(() => descifrar(CLAVE, ANA, { ...cifrado, datos }));
  }
  const iv = Buffer.from(cifrado.iv);
  iv[0] ^= 1;
  assert.throws(() => descifrar(CLAVE, ANA, { ...cifrado, iv }));
  assert.throws(() => descifrar(CLAVE, ANA, { ...cifrado, datos: Buffer.alloc(3) }));
});

test('COPIAS_CLAVE: 32 bytes en base64 (estándar o URL) prende la copia', () => {
  for (const texto of [CLAVE.toString('base64'), CLAVE.toString('base64url'), ` ${CLAVE.toString('base64')}\n`]) {
    const c = leerConfigCopia({ COPIAS_CLAVE: texto });
    assert.strictEqual(c.activa, true);
    assert.deepStrictEqual(c.clave, CLAVE);
    assert.strictEqual(c.claveVersion, CLAVE_VERSION);
  }
});

test('COPIAS_CLAVE que falta o no sirve: la copia queda apagada, sin tirar error y sin decir el valor', () => {
  assert.deepStrictEqual(leerConfigCopia({}), { activa: false, motivo: 'falta COPIAS_CLAVE' });
  assert.deepStrictEqual(leerConfigCopia({ COPIAS_CLAVE: '  ' }), { activa: false, motivo: 'falta COPIAS_CLAVE' });
  const invalidas = ['placeholder', crypto.randomBytes(16).toString('base64'), crypto.randomBytes(33).toString('base64'), 'no es base64!'];
  for (const COPIAS_CLAVE of invalidas) {
    const c = leerConfigCopia({ COPIAS_CLAVE });
    assert.strictEqual(c.activa, false);
    assert.strictEqual(c.motivo, 'COPIAS_CLAVE tiene que ser de 32 bytes en base64');
    assert.ok(!('clave' in c));
  }
});
