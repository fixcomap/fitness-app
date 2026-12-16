// Premium verificado en la API: el webhook de RevenueCat y el control en las rutas de IA.
const test = require('node:test');
const assert = require('node:assert');
const { leerConfigPremium, crearPremium, crearConsultaRevenueCat, MENSAJES_PREMIUM } = require('../src/premium');
const { crearSesiones } = require('../src/cuentas/sesiones');
const { DISPOSITIVO, iaFalsa, usoEnMemoria, conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');

const SECRETO = 's'.repeat(40);
const CONFIG = { exigido: true, webhook: { secreto: SECRETO } };
const ANONIMO = `$RCAnonymousID:${'a1'.repeat(16)}`;
const OTRO_ANONIMO = `$RCAnonymousID:${'b2'.repeat(16)}`;
const CUENTA = '6e0c1f9a-2b3d-4c5e-8f70-1a2b3c4d5e6f';
const OTRA_CUENTA = '7f1d2e3b-4c5d-4e6f-9a80-2b3c4d5e6f70';
const DIA_MS = 24 * 60 * 60 * 1000;

const pan = { nombre: 'Pan', gramos: 50, kcal: 130, proteinas: 4, carbos: 25, grasas: 1, confianza: 0.8 };

function evento(tipo, extra = {}) {
  return {
    api_version: '1.0',
    event: {
      id: 'x',
      type: tipo,
      app_user_id: ANONIMO,
      original_app_user_id: ANONIMO,
      aliases: [ANONIMO],
      entitlement_ids: ['Premium'],
      expiration_at_ms: Date.now() + 30 * DIA_MS,
      event_timestamp_ms: Date.now(),
      environment: 'PRODUCTION',
      ...extra,
    },
  };
}

async function conPremium(prueba, { config = CONFIG, revenuecat = null } = {}) {
  const { pool } = await poolDePrueba();
  const premium = crearPremium(pool, { revenuecat });
  const sesiones = crearSesiones(pool);
  const ia = iaFalsa({ texto: { items: [pan] } });
  const uso = usoEnMemoria();
  const auth = { sesiones };
  await conApp({ pool, ia, uso, auth, premium, configPremium: config }, async (pedir) => {
    const webhook = (cuerpo, autorizacion = SECRETO) =>
      pedir('POST', '/revenuecat/webhook', {
        headers: { 'Content-Type': 'application/json', ...(autorizacion && { Authorization: autorizacion }) },
        cuerpo: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
      });
    const comida = (headers = {}) =>
      pedir('POST', '/comida/texto', {
        headers: { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'application/json', ...headers },
        cuerpo: JSON.stringify({ texto: 'pan' }),
      });
    await prueba({ pool, premium, sesiones, ia, uso, webhook, comida });
  });
}

// ── Configuración ──

test('config: se exige por defecto en producción y no en local; el webhook necesita 32+ caracteres', () => {
  assert.strictEqual(leerConfigPremium({}, { esProduccion: true }).exigido, true);
  assert.strictEqual(leerConfigPremium({}).exigido, false);
  assert.strictEqual(leerConfigPremium({ IA_SOLO_PREMIUM: 'no' }, { esProduccion: true }).exigido, false);
  assert.strictEqual(leerConfigPremium({ IA_SOLO_PREMIUM: 'SI' }).exigido, true);
  assert.throws(() => leerConfigPremium({ IA_SOLO_PREMIUM: 'tal vez' }), /IA_SOLO_PREMIUM/);
  assert.deepStrictEqual(leerConfigPremium({ REVENUECAT_WEBHOOK_SECRETO: SECRETO }).webhook, { secreto: SECRETO });
  // El placeholder con que platform crea el secreto deja el webhook apagado (y el motivo no muestra el valor).
  const placeholder = leerConfigPremium({ REVENUECAT_WEBHOOK_SECRETO: 'placeholder' });
  assert.strictEqual(placeholder.webhook, null);
  assert.doesNotMatch(placeholder.motivo, /placeholder/);
});

test('config: la consulta a RevenueCat necesita una clave secreta (sk_)', () => {
  const clave = `sk_${'A1b2'.repeat(8)}`;
  assert.deepStrictEqual(leerConfigPremium({ REVENUECAT_API_KEY: ` ${clave} ` }).api, { clave });
  for (const valor of [undefined, '', 'placeholder', 'appl_publica1234567890abcd', 'sk_corta']) {
    const c = leerConfigPremium({ REVENUECAT_API_KEY: valor });
    assert.strictEqual(c.api, null, String(valor));
    assert.doesNotMatch(c.motivoApi, /placeholder|appl_/);
  }
});

test('se exige Premium sin con qué verificarlo: la app no se arma', async () => {
  await assert.rejects(conApp({ configPremium: CONFIG }, async () => {}), /Premium/);
});

// ── Webhook ──

test('webhook: sin el secreto 401, con otro 401, mal formado 400; sin configurar 503', async () => {
  await conPremium(async ({ webhook, premium }) => {
    assert.strictEqual((await webhook(evento('INITIAL_PURCHASE'), null)).status, 401);
    assert.strictEqual((await webhook(evento('INITIAL_PURCHASE'), 'otro'.repeat(10))).status, 401);
    assert.strictEqual((await webhook({ event: { type: 'INITIAL_PURCHASE' } })).status, 400);
    assert.strictEqual((await webhook('{no es json')).status, 400);
    assert.strictEqual(await premium.tiene(ANONIMO), false);
  });
  await conPremium(
    async ({ webhook }) => {
      assert.strictEqual((await webhook(evento('INITIAL_PURCHASE'))).status, 503);
    },
    { config: { exigido: true, webhook: null } },
  );
});

test('webhook: la compra da Premium al cliente y a sus alias, también con "Bearer"', async () => {
  await conPremium(async ({ webhook, premium }) => {
    const r = await webhook(evento('INITIAL_PURCHASE', { aliases: [ANONIMO, CUENTA] }), `Bearer ${SECRETO}`);
    assert.deepStrictEqual([r.status, r.body], [200, { ok: true, resultado: 'premium' }]);
    assert.strictEqual(await premium.tiene(ANONIMO), true);
    assert.strictEqual(await premium.tiene(CUENTA), true);
    assert.strictEqual(await premium.tiene(OTRO_ANONIMO), false);
  });
});

test('webhook: la cancelación lo deja hasta que vence; EXPIRATION lo corta', async () => {
  await conPremium(async ({ webhook, premium }) => {
    const t = Date.now();
    await webhook(evento('INITIAL_PURCHASE', { event_timestamp_ms: t }));
    await webhook(evento('CANCELLATION', { event_timestamp_ms: t + 1 }));
    assert.strictEqual(await premium.tiene(ANONIMO), true);
    const r = await webhook(evento('EXPIRATION', { event_timestamp_ms: t + 2 }));
    assert.strictEqual(r.body.resultado, 'vencido');
    assert.strictEqual(await premium.tiene(ANONIMO), false);
  });
});

test('webhook: un evento viejo que llega tarde no pisa a uno nuevo', async () => {
  await conPremium(async ({ webhook, premium }) => {
    const t = Date.now();
    await webhook(evento('EXPIRATION', { event_timestamp_ms: t }));
    await webhook(evento('RENEWAL', { event_timestamp_ms: t - 1000 }));
    assert.strictEqual(await premium.tiene(ANONIMO), false);
  });
});

test('webhook: vencido por fecha no es Premium; sin vencimiento (de por vida) sí', async () => {
  await conPremium(async ({ webhook, premium }) => {
    await webhook(evento('RENEWAL', { expiration_at_ms: Date.now() - 1000 }));
    assert.strictEqual(await premium.tiene(ANONIMO), false);
    await webhook(evento('NON_RENEWING_PURCHASE', { expiration_at_ms: null, event_timestamp_ms: Date.now() + 1 }));
    assert.strictEqual(await premium.tiene(ANONIMO), true);
  });
});

test('webhook: otros entitlements, TEST y eventos desconocidos se ignoran con 200', async () => {
  await conPremium(async ({ webhook, premium }) => {
    for (const cuerpo of [
      evento('INITIAL_PURCHASE', { entitlement_ids: ['Otro'] }),
      evento('TEST', { entitlement_ids: null }),
      evento('ALGO_NUEVO'),
    ]) {
      const r = await webhook(cuerpo);
      assert.deepStrictEqual([r.status, r.body.resultado], [200, 'ignorado']);
    }
    assert.strictEqual(await premium.tiene(ANONIMO), false);
  });
});

test('webhook: TRANSFER pasa el Premium de un cliente a otro', async () => {
  await conPremium(async ({ webhook, premium }) => {
    const t = Date.now();
    await webhook(evento('INITIAL_PURCHASE', { event_timestamp_ms: t }));
    const r = await webhook(
      evento('TRANSFER', { event_timestamp_ms: t + 1, entitlement_ids: null, transferred_from: [ANONIMO], transferred_to: [OTRO_ANONIMO] }),
    );
    assert.strictEqual(r.body.resultado, 'transferido');
    assert.strictEqual(await premium.tiene(ANONIMO), false);
    assert.strictEqual(await premium.tiene(OTRO_ANONIMO), true);
  });
});

test('limpiar borra solo lo que dejó de ser Premium hace más de 90 días', async () => {
  await conPremium(async ({ webhook, premium, pool }) => {
    await webhook(evento('INITIAL_PURCHASE'));
    await webhook(evento('EXPIRATION', { app_user_id: OTRO_ANONIMO, original_app_user_id: OTRO_ANONIMO, aliases: [] }));
    assert.strictEqual(await premium.limpiar(), 0);
    await pool.query(`UPDATE premium SET actualizado = now() - interval '91 days'`);
    assert.strictEqual(await premium.limpiar(), 1);
    assert.strictEqual(await premium.tiene(ANONIMO), true);
  });
});

// ── Rutas de IA ──

test('IA: sin X-Compras-Id o con un cliente sin Premium es 403, sin gastar uso ni llamar a la IA', async () => {
  await conPremium(async ({ comida, ia, uso }) => {
    for (const headers of [{}, { 'X-Compras-Id': ANONIMO }, { 'X-Compras-Id': 'cualquiera' }]) {
      const r = await comida(headers);
      assert.deepStrictEqual([r.status, r.body], [403, { error: MENSAJES_PREMIUM.sinPremium, motivo: 'premium' }]);
    }
    assert.strictEqual(ia.llamadas.length, 0);
    assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 0);
    assert.strictEqual(uso.global, 0);
  });
});

test('IA: con el id anónimo de un cliente Premium, pasa', async () => {
  await conPremium(async ({ webhook, comida, ia }) => {
    await webhook(evento('INITIAL_PURCHASE'));
    assert.strictEqual((await comida({ 'X-Compras-Id': ANONIMO })).status, 200);
    assert.strictEqual(ia.llamadas.length, 1);
  });
});

test('IA: el id de una cuenta solo vale con la sesión de esa cuenta', async () => {
  await conPremium(async ({ pool, webhook, comida, sesiones }) => {
    await pool.query('INSERT INTO cuentas (id, email) VALUES ($1, $2), ($3, $4)', [CUENTA, 'ana@m.com', OTRA_CUENTA, 'beto@m.com']);
    await webhook(evento('INITIAL_PURCHASE', { app_user_id: CUENTA, original_app_user_id: CUENTA, aliases: [CUENTA] }));
    const deAna = (await sesiones.abrir(CUENTA)).token;
    const deBeto = (await sesiones.abrir(OTRA_CUENTA)).token;

    assert.strictEqual((await comida({ 'X-Compras-Id': CUENTA })).status, 403);
    assert.strictEqual((await comida({ 'X-Compras-Id': CUENTA, Authorization: `Bearer ${deBeto}` })).status, 403);
    assert.strictEqual((await comida({ 'X-Compras-Id': CUENTA.toUpperCase(), Authorization: `Bearer ${deAna}` })).status, 200);
  });
});

test('IA: con IA_SOLO_PREMIUM=no no se pide nada', async () => {
  await conPremium(
    async ({ comida }) => {
      assert.strictEqual((await comida()).status, 200);
    },
    { config: { exigido: false, webhook: { secreto: SECRETO } } },
  );
});

test('IA: el control está en todas las rutas de IA', async () => {
  const { pool } = await poolDePrueba();
  const ia = iaFalsa({});
  await conApp({ pool, ia, uso: usoEnMemoria(), premium: crearPremium(pool), configPremium: CONFIG }, async (pedir) => {
    const headers = { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'application/json' };
    for (const ruta of ['/comida/foto', '/comida/tabla', '/comida/texto', '/cuerpo/grasa', '/coach', '/coach/consejo']) {
      const r = await pedir('POST', ruta, { headers, cuerpo: '{}' });
      assert.strictEqual(r.status, 403, ruta);
    }
  });
  assert.strictEqual(ia.llamadas.length, 0);
});

// ── Consulta a RevenueCat ──

const CLAVE_RC = `sk_${'x'.repeat(30)}`;

// Un fetch falso que responde como GET /v1/subscribers/{id} con esos entitlements.
function fetchFalso(responder) {
  const llamadas = [];
  const fetch = async (url, opciones) => {
    llamadas.push({ url, opciones });
    const { status = 200, entitlements = {} } = (await responder(url)) ?? {};
    return { ok: status < 300, status, json: async () => ({ subscriber: { entitlements } }) };
  };
  return { fetch, llamadas };
}

test('consulta: pide el cliente con la clave y lee el entitlement Premium', async () => {
  const ahora = Date.parse('2027-01-10T00:00:00Z');
  const respuestas = [
    [{ Premium: { expires_date: '2027-02-10T00:00:00Z' } }, { activo: true, vence: new Date('2027-02-10T00:00:00Z') }],
    [{ Premium: { expires_date: null } }, { activo: true, vence: null }],
    [{ Premium: { expires_date: '2027-01-01T00:00:00Z' } }, { activo: false, vence: new Date('2027-01-01T00:00:00Z') }],
    // Vencido pero en período de gracia (problema de cobro): sigue siendo Premium.
    [
      { Premium: { expires_date: '2027-01-01T00:00:00Z', grace_period_expires_date: '2027-01-15T00:00:00Z' } },
      { activo: true, vence: new Date('2027-01-15T00:00:00Z') },
    ],
    [{ Otro: { expires_date: null } }, { activo: false, vence: null }],
    [{}, { activo: false, vence: null }],
  ];
  for (const [entitlements, esperado] of respuestas) {
    const { fetch, llamadas } = fetchFalso(() => ({ entitlements }));
    const consultar = crearConsultaRevenueCat({ clave: CLAVE_RC, fetch, ahora: () => ahora });
    assert.deepStrictEqual(await consultar(ANONIMO), esperado, JSON.stringify(entitlements));
    assert.strictEqual(llamadas[0].url, `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(ANONIMO)}`);
    assert.strictEqual(llamadas[0].opciones.headers.Authorization, `Bearer ${CLAVE_RC}`);
  }
  const { fetch } = fetchFalso(() => ({ status: 500 }));
  await assert.rejects(crearConsultaRevenueCat({ clave: CLAVE_RC, fetch })(ANONIMO), /500/);
});

test('tiene: si la tabla no lo conoce pregunta a RevenueCat y, si lo tiene, lo guarda', async () => {
  const { pool } = await poolDePrueba();
  const llamadas = [];
  const vence = new Date(Date.now() + 30 * DIA_MS);
  const revenuecat = async (cliente) => (llamadas.push(cliente), { activo: true, vence });
  const premium = crearPremium(pool, { revenuecat });
  assert.strictEqual(await premium.tiene(ANONIMO), true);
  assert.strictEqual(await premium.tiene(ANONIMO), true);
  assert.deepStrictEqual(llamadas, [ANONIMO]); // la segunda ya sale de la tabla
  const { rows } = await pool.query('SELECT activo, vence FROM premium WHERE cliente = $1', [ANONIMO]);
  assert.deepStrictEqual(rows, [{ activo: true, vence }]);
});

test('tiene: un "no" o un error de RevenueCat queda en caché 15 segundos', async () => {
  const { pool } = await poolDePrueba();
  let ahora = Date.now();
  const llamadas = [];
  let respuesta = () => ({ activo: false, vence: null });
  const revenuecat = async (cliente) => (llamadas.push(cliente), respuesta());
  const premium = crearPremium(pool, { revenuecat, ahora: () => ahora });

  assert.strictEqual(await premium.tiene(ANONIMO), false);
  assert.strictEqual(await premium.tiene(ANONIMO), false);
  assert.strictEqual(llamadas.length, 1);
  assert.strictEqual(await premium.tiene(OTRO_ANONIMO), false); // el caché es por cliente
  assert.strictEqual(llamadas.length, 2);

  // Pasado el caché vuelve a preguntar: compró recién y ahora sí.
  ahora += 15 * 1000;
  respuesta = () => ({ activo: true, vence: null });
  assert.strictEqual(await premium.tiene(ANONIMO), true);
  assert.strictEqual(llamadas.length, 3);

  // RevenueCat caído: 403 (no Premium) sin preguntar en cada pedido.
  respuesta = () => {
    throw new Error('RevenueCat respondió 503');
  };
  const error = console.error;
  const errores = [];
  console.error = (m) => errores.push(m);
  try {
    assert.strictEqual(await premium.tiene(OTRO_ANONIMO), false);
    assert.strictEqual(await premium.tiene(OTRO_ANONIMO), false);
    assert.strictEqual(llamadas.length, 4);
    ahora += 15 * 1000;
    assert.strictEqual(await premium.tiene(OTRO_ANONIMO), false);
  } finally {
    console.error = error;
  }
  assert.strictEqual(llamadas.length, 5);
  assert.match(errores[0], /RevenueCat respondió 503/);
  assert.doesNotMatch(errores.join('\n'), /sk_/);
});

test('tiene: lo guardado por la consulta lo pisa un EXPIRATION posterior del webhook', async () => {
  const { pool } = await poolDePrueba();
  const premium = crearPremium(pool, { revenuecat: async () => ({ activo: true, vence: null }) });
  assert.strictEqual(await premium.tiene(ANONIMO), true);
  await premium.aplicar({ ...evento('EXPIRATION').event, event_timestamp_ms: Date.now() + 1000 });
  const { rows } = await pool.query('SELECT activo FROM premium WHERE cliente = $1', [ANONIMO]);
  assert.deepStrictEqual(rows, [{ activo: false }]);
});

test('IA: recién comprado, sin webhook todavía, pasa con la consulta a RevenueCat', async () => {
  const { fetch, llamadas } = fetchFalso(() => ({ entitlements: { Premium: { expires_date: null } } }));
  const revenuecat = crearConsultaRevenueCat({ clave: CLAVE_RC, fetch });
  await conPremium(
    async ({ comida, ia }) => {
      assert.strictEqual((await comida({ 'X-Compras-Id': ANONIMO })).status, 200);
      assert.strictEqual((await comida({ 'X-Compras-Id': ANONIMO })).status, 200);
      assert.strictEqual(ia.llamadas.length, 2);
      assert.strictEqual(llamadas.length, 1);
    },
    { revenuecat },
  );
});

test('IA: sin id válido, o el id de una cuenta sin su sesión, no se pregunta a RevenueCat', async () => {
  const { fetch, llamadas } = fetchFalso(() => ({ entitlements: { Premium: { expires_date: null } } }));
  const revenuecat = crearConsultaRevenueCat({ clave: CLAVE_RC, fetch });
  await conPremium(
    async ({ comida }) => {
      for (const headers of [{}, { 'X-Compras-Id': 'cualquiera' }, { 'X-Compras-Id': CUENTA }]) {
        assert.strictEqual((await comida(headers)).status, 403);
      }
      assert.strictEqual(llamadas.length, 0);
    },
    { revenuecat },
  );
});
