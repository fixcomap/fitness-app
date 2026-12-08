const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');
const { crearAuth } = require('../src/cuentas');
const { leerConfigCuentas } = require('../src/cuentas/config');
const { crearClavesGoogle, ErrorTokenGoogle, verificarTokenGoogle } = require('../src/cuentas/google');
const { MENSAJES_CUENTAS: M } = require('../src/rutasCuentas');

const WEB = '123456789012-abcdefghijklmnop.apps.googleusercontent.com';
const OTRA_APP = '999999999999-zzzzzzzzzzzzzzzz.apps.googleusercontent.com';
const AHORA = Date.parse('2026-12-07T12:00:00Z');
const JSON_H = { 'Content-Type': 'application/json' };

// Un par de claves como las de Google, con su kid.
function claveDePrueba(kid = 'clave-1') {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid, privada: privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}
const CLAVE = claveDePrueba();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(datos = {}, { clave = CLAVE, cabecera = {} } = {}) {
  const h = b64({ alg: 'RS256', kid: clave.kid, typ: 'JWT', ...cabecera });
  const p = b64({
    iss: 'https://accounts.google.com',
    aud: WEB,
    sub: '1100220033',
    email: 'Ana@Gmail.com',
    email_verified: true,
    iat: AHORA / 1000 - 10,
    exp: AHORA / 1000 + 3600,
    ...datos,
  });
  const firma = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), clave.privada).toString('base64url');
  return `${h}.${p}.${firma}`;
}

// Las claves de Google servidas por un fetch de mentira, que cuenta los pedidos.
function fetchClaves(jwks = [CLAVE.jwk], cacheControl = 'public, max-age=1000') {
  const f = async () => {
    f.pedidos++;
    return { ok: true, headers: new Headers({ 'cache-control': cacheControl }), json: async () => ({ keys: jwks }) };
  };
  f.pedidos = 0;
  return f;
}

const verificar = (t, { fetch = fetchClaves(), ahora = () => AHORA } = {}) =>
  verificarTokenGoogle(t, { clientes: [WEB], clave: crearClavesGoogle({ fetch, ahora }), ahora });

test('un token de Google válido: el sub y el email verificado (en minúscula)', async () => {
  assert.deepStrictEqual(await verificar(token()), { sub: '1100220033', email: 'ana@gmail.com' });
  assert.deepStrictEqual(await verificar(token({ iss: 'accounts.google.com', aud: [OTRA_APP, WEB] })), {
    sub: '1100220033',
    email: 'ana@gmail.com',
  });
});

test('sin email verificado, el email es null', async () => {
  assert.strictEqual((await verificar(token({ email_verified: false }))).email, null);
  assert.strictEqual((await verificar(token({ email: undefined }))).email, null);
});

test('se rechaza: otra app, otro emisor, vencido, sin sub, firma de otra clave, alg distinto, basura', async () => {
  const otraClave = { ...claveDePrueba('clave-1') }; // mismo kid, otra clave privada
  const malos = [
    token({ aud: OTRA_APP }),
    token({ iss: 'https://evil.example' }),
    token({ exp: AHORA / 1000 - 3600 }),
    token({ iat: AHORA / 1000 + 3600 }),
    token({ sub: '' }),
    token({}, { clave: otraClave }),
    token({}, { cabecera: { alg: 'none' } }),
    token({}, { cabecera: { alg: 'HS256' } }),
    token({}, { clave: claveDePrueba('otra') }),
    'a.b.c',
    'nada',
    undefined,
  ];
  for (const t of malos) await assert.rejects(verificar(t), ErrorTokenGoogle);
  // Un token con la firma cambiada.
  const bueno = token();
  await assert.rejects(verificar(`${bueno.slice(0, -4)}AAAA`), ErrorTokenGoogle);
});

test('las claves se guardan lo que dice Google, y una desconocida no las baja más de una vez por minuto', async () => {
  let ahora = AHORA;
  const fetch = fetchClaves();
  const clave = crearClavesGoogle({ fetch, ahora: () => ahora });
  assert.ok(await clave('clave-1'));
  assert.ok(await clave('clave-1'));
  assert.strictEqual(fetch.pedidos, 1);
  assert.strictEqual(await clave('desconocida'), null);
  assert.strictEqual(await clave('desconocida'), null);
  assert.strictEqual(fetch.pedidos, 1); // recién se bajaron: no se vuelven a pedir
  ahora += 61 * 1000;
  assert.strictEqual(await clave('desconocida'), null);
  assert.strictEqual(fetch.pedidos, 2);
  ahora += 1000 * 1000; // pasó el max-age
  await clave('clave-1');
  assert.strictEqual(fetch.pedidos, 3);
});

test('config: GOOGLE_CLIENT_IDS vacío o inválido apaga Google sin apagar las cuentas', () => {
  const base = { AUTH_SECRETO: 'x'.repeat(32) };
  assert.deepStrictEqual(leerConfigCuentas({ ...base, GOOGLE_CLIENT_IDS: ` ${WEB} , ${OTRA_APP}` }).google, { clientes: [WEB, OTRA_APP] });
  const vacia = leerConfigCuentas(base);
  assert.strictEqual(vacia.activas, true);
  assert.strictEqual(vacia.google.clientes, null);
  assert.strictEqual(leerConfigCuentas({ ...base, GOOGLE_CLIENT_IDS: 'placeholder' }).google.clientes, null);
});

// ── Rutas ──

async function conGoogle(prueba, { google = true } = {}) {
  const { db, pool } = await poolDePrueba();
  const config = {
    activas: true,
    secreto: 'x'.repeat(32),
    mail: { proveedor: 'consola', topeDia: 90 },
    google: { clientes: google ? [WEB] : null },
  };
  const auth = crearAuth(pool, config, { clavesGoogle: crearClavesGoogle({ fetch: fetchClaves() }) });
  await conApp({ pool, auth }, (pedir) => {
    const post = (ruta, cuerpo) => pedir('POST', ruta, { headers: JSON_H, cuerpo: JSON.stringify(cuerpo) });
    return prueba({ post, pedir, db, auth });
  });
}

// Los tokens de las rutas, con el reloj de verdad.
const tokenAhora = (datos = {}) =>
  token({ iat: Math.floor(Date.now() / 1000) - 10, exp: Math.floor(Date.now() / 1000) + 3600, ...datos });

test('GET /auth/metodos: Google con el client ID web, o null si no está configurado', async () => {
  await conGoogle(async ({ pedir }) => {
    const r = await pedir('GET', '/auth/metodos');
    assert.deepStrictEqual([r.status, r.body], [200, { email: true, google: { clienteWeb: WEB } }]);
  });
  await conGoogle(
    async ({ pedir, post }) => {
      assert.deepStrictEqual((await pedir('GET', '/auth/metodos')).body.google, null);
      const r = await post('/auth/google', { idToken: tokenAhora() });
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.sinGoogle, motivo: 'google' }]);
    },
    { google: false },
  );
});

test('POST /auth/google: crea la cuenta, abre sesión, y la próxima vez entra a la misma', async () => {
  await conGoogle(async ({ post, pedir, db }) => {
    const r = await post('/auth/google', { idToken: tokenAhora(), nombreCelu: 'Moto' });
    assert.strictEqual(r.status, 200);
    assert.match(r.body.sesion, /^[A-Za-z0-9_-]{43}$/);
    assert.deepStrictEqual([r.body.cuenta.email, r.body.cuenta.nueva], ['ana@gmail.com', true]);

    // Aunque cambie el email de la cuenta de Google, el sub es el mismo: la misma cuenta.
    const otra = await post('/auth/google', { idToken: tokenAhora({ email: 'ana.nueva@gmail.com' }) });
    assert.deepStrictEqual([otra.body.cuenta.id, otra.body.cuenta.nueva], [r.body.cuenta.id, false]);

    const cuenta = await pedir('GET', '/cuenta', { headers: { Authorization: `Bearer ${r.body.sesion}` } });
    assert.deepStrictEqual(cuenta.body.metodos, ['google']);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM cuentas');
    assert.strictEqual(rows[0].n, 1);
  });
});

test('POST /auth/google con el email de una cuenta que ya existe: suma Google a esa cuenta', async () => {
  await conGoogle(async ({ post, pedir, auth }) => {
    const porEmail = await auth.cuentas.entrarConEmail('ana@gmail.com');
    const r = await post('/auth/google', { idToken: tokenAhora() });
    assert.deepStrictEqual([r.body.cuenta.id, r.body.cuenta.nueva], [porEmail.id, false]);
    const cuenta = await pedir('GET', '/cuenta', { headers: { Authorization: `Bearer ${r.body.sesion}` } });
    assert.deepStrictEqual(cuenta.body.metodos, ['email', 'google']);
  });
});

test('POST /auth/google: token inválido 401, sin email verificado 400; no crea nada', async () => {
  await conGoogle(async ({ post, db }) => {
    for (const idToken of [token({ exp: 1 }), tokenAhora({ aud: OTRA_APP }), 'basura', undefined]) {
      const r = await post('/auth/google', { idToken });
      assert.deepStrictEqual([r.status, r.body], [401, { error: M.googleInvalido, motivo: 'token' }]);
    }
    const sinEmail = await post('/auth/google', { idToken: tokenAhora({ email_verified: false }) });
    assert.deepStrictEqual([sinEmail.status, sinEmail.body], [400, { error: M.googleSinEmail, motivo: 'email' }]);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM cuentas');
    assert.strictEqual(rows[0].n, 0);
  });
});
