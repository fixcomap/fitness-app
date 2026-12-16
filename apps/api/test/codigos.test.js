const test = require('node:test');
const assert = require('node:assert');
const { poolDePrueba } = require('./base');
const { leerConfigCuentas, TOPE_DIA_POR_DEFECTO, codigoTrivial } = require('../src/cuentas/config');
const { URL_RESEND, ErrorMail, textoMail, crearMailer } = require('../src/cuentas/mail');
const {
  LIMITES_CODIGOS,
  normalizarEmail,
  generarCodigo,
  leerCodigo,
  claveIp,
  hmac,
  crearCodigos,
} = require('../src/cuentas/codigos');

const SECRETO = 'x'.repeat(32);
const ANA = 'ana@mail.com';
// Valores de prueba: los reales solo están en Secret Manager.
const REVISION = { email: 'revision-prueba@m.com', codigo: '482913' };

async function conCodigos({ topeDia = 90, revision = null } = {}) {
  const { db, pool } = await poolDePrueba();
  return { db, codigos: crearCodigos(pool, { secreto: SECRETO, topeDia, revision }) };
}

// ── Configuración ──

test('config: sin AUTH_SECRETO las cuentas quedan apagadas, sin romper la API', () => {
  assert.deepStrictEqual(leerConfigCuentas({}), { activas: false, motivo: 'falta AUTH_SECRETO' });
  assert.deepStrictEqual(leerConfigCuentas({}, { esProduccion: true }), { activas: false, motivo: 'falta AUTH_SECRETO' });
});

test('config: con AUTH_SECRETO corto (el placeholder de platform) las cuentas quedan apagadas y la API arranca', () => {
  const apagadas = { activas: false, motivo: 'AUTH_SECRETO tiene menos de 32 caracteres' };
  for (const esProduccion of [false, true]) {
    assert.deepStrictEqual(leerConfigCuentas({ AUTH_SECRETO: 'placeholder' }, { esProduccion }), apagadas);
    assert.deepStrictEqual(leerConfigCuentas({ AUTH_SECRETO: 'x'.repeat(31), MAIL_PROVEEDOR: 'resend' }, { esProduccion }), apagadas);
  }
  // El motivo que se loguea no muestra el valor.
  assert.ok(!apagadas.motivo.includes('placeholder'));
  assert.strictEqual(leerConfigCuentas({ AUTH_SECRETO: 'x'.repeat(32) }).activas, true);
});

test('config: resend con clave y remitente; consola solo en desarrollo', () => {
  const base = { AUTH_SECRETO: SECRETO };
  assert.deepStrictEqual(leerConfigCuentas(base).mail, { proveedor: null, motivo: 'MAIL_PROVEEDOR vacío', topeDia: 90 });
  assert.deepStrictEqual(leerConfigCuentas({ ...base, MAIL_PROVEEDOR: 'consola' }).mail, { proveedor: 'consola', topeDia: 90 });
  assert.throws(() => leerConfigCuentas({ ...base, MAIL_PROVEEDOR: 'consola' }, { esProduccion: true }), /solo para desarrollo/);
  assert.throws(() => leerConfigCuentas({ ...base, MAIL_PROVEEDOR: 'sendgrid' }), /inválido/);

  const resend = { ...base, MAIL_PROVEEDOR: 'resend', RESEND_API_KEY: 're_123', MAIL_REMITENTE: 'UnaMás <c@m.com>' };
  assert.deepStrictEqual(leerConfigCuentas({ ...resend, MAIL_TOPE_DIA: '50' }).mail, {
    proveedor: 'resend',
    clave: 're_123',
    remitente: 'UnaMás <c@m.com>',
    topeDia: 50,
  });
  // Sin clave: en desarrollo queda apagado; en producción no arranca. El error no muestra valores.
  assert.strictEqual(leerConfigCuentas({ ...resend, RESEND_API_KEY: '' }).mail.proveedor, null);
  assert.throws(() => leerConfigCuentas({ ...resend, RESEND_API_KEY: '' }, { esProduccion: true }), /Falta RESEND_API_KEY/);
  assert.throws(() => leerConfigCuentas({ ...resend, MAIL_REMITENTE: '' }), /Falta MAIL_REMITENTE/);
  assert.throws(() => leerConfigCuentas({ ...resend, MAIL_TOPE_DIA: '0' }), /MAIL_TOPE_DIA/);
  assert.strictEqual(TOPE_DIA_POR_DEFECTO, 90);
});

test('config: la cuenta de revisión, con email y código de 6 dígitos; si no, apagada sin mostrar valores', () => {
  const base = { AUTH_SECRETO: SECRETO };
  const revision = (env) => leerConfigCuentas({ ...base, ...env }).revision;
  assert.deepStrictEqual(revision({}), { revision: null, motivo: 'sin configurar' });
  assert.deepStrictEqual(revision({ REVISION_EMAIL: ' Revision-Prueba@M.com ', REVISION_CODIGO: ' 482913 ' }), {
    revision: REVISION,
  });

  const apagadas = [
    { REVISION_CODIGO: '482913' },
    { REVISION_EMAIL: 'placeholder', REVISION_CODIGO: '482913' },
    { REVISION_EMAIL: REVISION.email },
    { REVISION_EMAIL: REVISION.email, REVISION_CODIGO: 'placeholder' },
    { REVISION_EMAIL: REVISION.email, REVISION_CODIGO: '48291' },
    { REVISION_EMAIL: REVISION.email, REVISION_CODIGO: '4829134' },
    { REVISION_EMAIL: REVISION.email, REVISION_CODIGO: '123456' },
  ];
  for (const env of apagadas) {
    const { revision: r, motivo } = revision(env);
    assert.strictEqual(r, null, JSON.stringify(env));
    assert.ok(!motivo.includes('482913') && !motivo.includes('revision-prueba') && !motivo.includes('placeholder'));
  }
  // Sin cuentas no hay cuenta de revisión.
  assert.strictEqual(leerConfigCuentas({ REVISION_EMAIL: REVISION.email, REVISION_CODIGO: '482913' }).revision, undefined);
});

test('config: un código fijo fácil de adivinar no sirve (iguales o seguidos)', () => {
  for (const c of ['000000', '999999', '123456', '012345', '654321', '987654', '890123']) assert.ok(codigoTrivial(c), c);
  for (const c of ['482913', '112233', '121212', '135791', '000001']) assert.ok(!codigoTrivial(c), c);
});

// ── Mail ──

test('mail: el texto lleva el código, cuánto dura y qué hacer si no lo pediste', () => {
  const { asunto, texto, html } = textoMail('012345', 10);
  assert.strictEqual(asunto, 'Tu código de UnaMás: 012345');
  assert.match(texto, /012345[\s\S]*Vence en 10 minutos[\s\S]*Si no lo pediste/);
  assert.match(html, /012345/);
});

test('mail con Resend: un POST con la clave en el header y sin SDK', async () => {
  const pedidos = [];
  const mailer = crearMailer(
    { proveedor: 'resend', clave: 're_123', remitente: 'UnaMás <c@m.com>' },
    { fetch: async (url, opciones) => (pedidos.push({ url, opciones }), { ok: true, status: 200 }) },
  );
  await mailer.enviarCodigo(ANA, '123456');
  const [{ url, opciones }] = pedidos;
  assert.strictEqual(url, URL_RESEND);
  assert.strictEqual(opciones.method, 'POST');
  assert.strictEqual(opciones.headers.Authorization, 'Bearer re_123');
  const cuerpo = JSON.parse(opciones.body);
  assert.deepStrictEqual([cuerpo.from, cuerpo.to, cuerpo.subject], ['UnaMás <c@m.com>', [ANA], 'Tu código de UnaMás: 123456']);
});

test('mail con Resend: sin cupo (429) o cualquier otra falla, con su tipo', async () => {
  const con = (respuesta) =>
    crearMailer({ proveedor: 'resend', clave: 'k', remitente: 'r' }, { fetch: async () => respuesta() }).enviarCodigo(ANA, '1');
  await assert.rejects(con(() => ({ ok: false, status: 429 })), (e) => e instanceof ErrorMail && e.tipo === 'sinCupo');
  await assert.rejects(con(() => ({ ok: false, status: 500 })), (e) => e.tipo === 'falla');
  await assert.rejects(
    con(() => Promise.reject(new Error('sin red'))),
    (e) => e.tipo === 'falla' && !e.message.includes(ANA),
  );
});

test('mail con Resend: el error lleva el name y el message de Resend, sin direcciones ni la clave', async () => {
  const clave = 're_secreta_123';
  const con = (cuerpo) =>
    crearMailer(
      { proveedor: 'resend', clave, remitente: 'UnaMás <codigo@mail.fixcomap.com>' },
      { fetch: async () => ({ ok: false, status: 403, json: cuerpo }) },
    ).enviarCodigo(ANA, '123456');

  await assert.rejects(
    con(async () => ({
      statusCode: 403,
      name: 'validation_error',
      message: 'The mail.fixcomap.com domain is not verified. Please, add and verify your domain.',
    })),
    (e) =>
      e.tipo === 'falla' &&
      e.message ===
        'Resend respondió 403: validation_error: The mail.fixcomap.com domain is not verified. Please, add and verify your domain.',
  );
  await assert.rejects(
    con(async () => ({
      name: 'validation_error',
      message: `You can only send testing emails to your own email address (${ANA}). Key ${clave}, from codigo@mail.fixcomap.com`,
    })),
    (e) =>
      e.message.includes('validation_error: You can only send testing emails') &&
      e.message.includes('([email])') &&
      !e.message.includes(ANA) &&
      !e.message.includes('codigo@') &&
      !e.message.includes(clave) &&
      !e.message.includes('123456'),
  );
  // Si el cuerpo no es JSON, queda solo el estado.
  await assert.rejects(
    con(async () => {
      throw new SyntaxError('no es JSON');
    }),
    (e) => e.message === 'Resend respondió 403',
  );
  // Un message larguísimo se corta.
  await assert.rejects(con(async () => ({ name: 'x', message: 'a'.repeat(1000) })), (e) => e.message.length < 350);
});

test('mail por consola (desarrollo): lo muestra en la terminal; sin proveedor no hay mailer', async () => {
  const lineas = [];
  await crearMailer({ proveedor: 'consola' }, { log: (l) => lineas.push(l) }).enviarCodigo(ANA, '123456');
  assert.match(lineas[0], /ana@mail\.com: 123456/);
  assert.strictEqual(crearMailer({ proveedor: null }), null);
});

// ── Formatos ──

test('el email se normaliza y se valida', () => {
  assert.strictEqual(normalizarEmail('  Ana@Mail.COM '), ANA);
  assert.strictEqual(normalizarEmail('ana'), null);
  assert.strictEqual(normalizarEmail('ana@'), null);
  assert.strictEqual(normalizarEmail(`${'a'.repeat(250)}@m.com`), null);
  assert.strictEqual(normalizarEmail(42), null);
});

test('el código: 6 dígitos al azar; se acepta pegado con espacios', () => {
  for (let i = 0; i < 50; i++) assert.match(generarCodigo(), /^\d{6}$/);
  assert.strictEqual(leerCodigo('012345'), '012345');
  assert.strictEqual(leerCodigo(' 012 345 '), '012345');
  assert.strictEqual(leerCodigo('12345'), null);
  assert.strictEqual(leerCodigo('12345a'), null);
  assert.strictEqual(leerCodigo(12345), null);
});

// ── Pedir y verificar ──

test('vence a los 10 minutos, 5 intentos, 3 mails cada 15 minutos y 10 por día; por IP, 5 y 10', () => {
  assert.deepStrictEqual(LIMITES_CODIGOS, {
    vigenciaMinutos: 10,
    intentos: 5,
    porEmailCada15Min: 3,
    porEmailPorDia: 10,
    porIpCada15Min: 5,
    porIpPorDia: 10,
  });
});

test('claveIp: la IPv4 tal cual, la IPv6 por su red /64 y lo que no es IP, null', () => {
  assert.strictEqual(claveIp('190.12.34.56'), '190.12.34.56');
  assert.strictEqual(claveIp('::ffff:190.12.34.56'), '190.12.34.56');
  assert.strictEqual(claveIp('2800:810:4ab:12cd:1111:2222:3333:4444'), '2800:810:4ab:12cd::/64');
  // La misma red /64 escrita de otras formas, o con otra parte final, da lo mismo.
  assert.strictEqual(claveIp('2800:0810:04AB:12cd::1'), '2800:810:4ab:12cd::/64');
  assert.strictEqual(claveIp('2800:810:4ab:12cd:ffff::9%eth0'), '2800:810:4ab:12cd::/64');
  assert.strictEqual(claveIp('2800:810::1'), '2800:810:0:0::/64');
  assert.strictEqual(claveIp('64:ff9b::190.12.34.56'), '64:ff9b:0:0::/64');
  for (const malo of [undefined, null, '', 'localhost', '1.2.3', '999.1.1.1', 'gggg::1', 42]) {
    assert.strictEqual(claveIp(malo), null, String(malo));
  }
});

test('pedir: en la base no quedan ni el email ni el código en claro', async () => {
  const { db, codigos } = await conCodigos();
  const { permitido, codigo } = await codigos.pedir(ANA);
  assert.ok(permitido);
  const filas = JSON.stringify([
    ...(await db.query('SELECT * FROM codigos_email')).rows,
    ...(await db.query('SELECT * FROM envios_email')).rows,
  ]);
  assert.ok(!filas.includes(ANA) && !filas.includes(codigo));
  const [fila] = (await db.query('SELECT email_hmac, vence FROM codigos_email')).rows;
  assert.deepStrictEqual(Buffer.from(fila.email_hmac), hmac(SECRETO, `email:${ANA}`));
  assert.strictEqual(Math.round((fila.vence - Date.now()) / 60_000), 10);
});

test('verificar: el código correcto entra una sola vez', async () => {
  const { codigos } = await conCodigos();
  const { codigo } = await codigos.pedir(ANA);
  assert.deepStrictEqual(await codigos.verificar(ANA, codigo), { resultado: 'ok' });
  assert.deepStrictEqual(await codigos.verificar(ANA, codigo), { resultado: 'vencido' });
});

test('verificar: el código es de ese email y no de otro', async () => {
  const { codigos } = await conCodigos();
  const { codigo } = await codigos.pedir(ANA);
  assert.deepStrictEqual(await codigos.verificar('beto@mail.com', codigo), { resultado: 'vencido' });
  await codigos.pedir('beto@mail.com');
  assert.strictEqual((await codigos.verificar('beto@mail.com', codigo)).resultado, 'incorrecto');
});

test('verificar: vencido no sirve', async () => {
  const { db, codigos } = await conCodigos();
  const { codigo } = await codigos.pedir(ANA);
  await db.query(`UPDATE codigos_email SET vence = now() - interval '1 second'`);
  assert.deepStrictEqual(await codigos.verificar(ANA, codigo), { resultado: 'vencido' });
});

test('verificar: con 5 errores se borra y ni el correcto sirve después', async () => {
  const { codigos } = await conCodigos();
  const { codigo } = await codigos.pedir(ANA);
  const otro = codigo === '000000' ? '000001' : '000000';
  for (let quedan = 4; quedan >= 1; quedan--) {
    assert.deepStrictEqual(await codigos.verificar(ANA, otro), { resultado: 'incorrecto', quedan });
  }
  assert.deepStrictEqual(await codigos.verificar(ANA, otro), { resultado: 'agotado' });
  assert.deepStrictEqual(await codigos.verificar(ANA, codigo), { resultado: 'vencido' });
});

test('verificar: intentos a la vez no se saltean el límite', async () => {
  const { codigos } = await conCodigos();
  const { codigo } = await codigos.pedir(ANA);
  const otro = codigo === '000000' ? '000001' : '000000';
  const resultados = await Promise.all(Array.from({ length: 8 }, () => codigos.verificar(ANA, otro)));
  assert.strictEqual(resultados.filter((r) => r.resultado !== 'vencido').length, 5);
  assert.deepStrictEqual(await codigos.verificar(ANA, codigo), { resultado: 'vencido' });
});

test('pedir otro reemplaza al anterior y reinicia los intentos', async () => {
  const { codigos } = await conCodigos();
  const primero = await codigos.pedir(ANA);
  let segundo = await codigos.pedir(ANA);
  while (segundo.codigo === primero.codigo) segundo = await codigos.pedir(ANA);
  assert.strictEqual((await codigos.verificar(ANA, primero.codigo)).resultado, 'incorrecto');
  assert.deepStrictEqual(await codigos.verificar(ANA, segundo.codigo), { resultado: 'ok' });
});

test('límite por email: 3 cada 15 minutos y 10 en el día; no afecta a otros emails', async () => {
  const { db, codigos } = await conCodigos();
  for (let i = 0; i < 3; i++) assert.ok((await codigos.pedir(ANA)).permitido);
  assert.deepStrictEqual(await codigos.pedir(ANA), { permitido: false, motivo: 'email' });
  assert.ok((await codigos.pedir('beto@mail.com')).permitido);

  // Pasados los 15 minutos se puede de nuevo, hasta llegar a 10 en el día.
  await db.query(`UPDATE envios_email SET enviado = now() - interval '20 minutes'`);
  await db.query(
    `INSERT INTO envios_email (email_hmac, enviado) SELECT $1, now() - interval '2 hours' FROM generate_series(1, 7)`,
    [hmac(SECRETO, `email:${ANA}`)],
  );
  assert.deepStrictEqual(await codigos.pedir(ANA), { permitido: false, motivo: 'email' });

  // Lo de hace más de un día ya no cuenta.
  await db.query(`UPDATE envios_email SET enviado = now() - interval '25 hours'`);
  assert.ok((await codigos.pedir(ANA)).permitido);
});

test('límite por IP: 5 cada 15 minutos y 10 en el día, aunque cada email sea distinto; no afecta a otras IP', async () => {
  const { db, codigos } = await conCodigos();
  const ip = '190.12.34.56';
  for (let i = 0; i < 5; i++) assert.ok((await codigos.pedir(`a${i}@m.com`, { ip })).permitido);
  assert.deepStrictEqual(await codigos.pedir('nuevo@m.com', { ip }), { permitido: false, motivo: 'ip' });
  assert.ok((await codigos.pedir('nuevo@m.com', { ip: '190.12.34.57' })).permitido);
  // Sin IP no se cuenta por IP (como los reportes, que no son códigos).
  assert.ok((await codigos.pedir('sin-ip@m.com')).permitido);

  // Pasados los 15 minutos se puede de nuevo, hasta llegar a 10 en el día.
  await db.query(`UPDATE envios_email SET enviado = now() - interval '20 minutes'`);
  for (let i = 5; i < 10; i++) assert.ok((await codigos.pedir(`a${i}@m.com`, { ip })).permitido);
  await db.query(`UPDATE envios_email SET enviado = now() - interval '20 minutes'`);
  assert.deepStrictEqual(await codigos.pedir('otro@m.com', { ip }), { permitido: false, motivo: 'ip' });

  // Lo de hace más de un día ya no cuenta.
  await db.query(`UPDATE envios_email SET enviado = now() - interval '25 hours'`);
  assert.ok((await codigos.pedir('otro@m.com', { ip })).permitido);
});

test('límite por IP: en IPv6 cuenta la red /64 entera', async () => {
  const { codigos } = await conCodigos();
  for (let i = 0; i < 5; i++) {
    assert.ok((await codigos.pedir(`a${i}@m.com`, { ip: `2800:810:4ab:12cd::${i + 1}` })).permitido);
  }
  assert.deepStrictEqual(await codigos.pedir('b@m.com', { ip: '2800:810:4ab:12cd:9::9' }), { permitido: false, motivo: 'ip' });
  assert.ok((await codigos.pedir('b@m.com', { ip: '2800:810:4ab:12ce::1' })).permitido);
});

test('límite por IP: en la base queda solo el HMAC de la IP', async () => {
  const { db, codigos } = await conCodigos();
  await codigos.pedir(ANA, { ip: '190.12.34.56' });
  const { rows } = await db.query('SELECT ip_hmac FROM envios_email');
  assert.deepStrictEqual(Buffer.from(rows[0].ip_hmac), hmac(SECRETO, 'ip:190.12.34.56'));
  assert.ok(!Buffer.from(rows[0].ip_hmac).toString('latin1').includes('190.12'));
});

test('tope diario entre todos: al llegar, nadie más recibe mails', async () => {
  const { codigos } = await conCodigos({ topeDia: 3 });
  for (const email of ['a@m.com', 'b@m.com', 'c@m.com']) assert.ok((await codigos.pedir(email)).permitido);
  assert.deepStrictEqual(await codigos.pedir('d@m.com'), { permitido: false, motivo: 'total' });
});

// ── Cuenta de revisión ──

test('revisión: su email recibe el código fijo, sin mail; los demás, uno al azar', async () => {
  const { db, codigos } = await conCodigos({ revision: REVISION });
  assert.deepStrictEqual(await codigos.pedir(REVISION.email), { permitido: true, codigo: REVISION.codigo, sinMail: true });
  const ana = await codigos.pedir(ANA);
  assert.strictEqual(ana.sinMail, false);
  assert.match(ana.codigo, /^\d{6}$/);
  // En la base, como cualquier otro: solo HMAC.
  const filas = JSON.stringify((await db.query('SELECT * FROM codigos_email')).rows);
  assert.ok(!filas.includes(REVISION.codigo) && !filas.includes(REVISION.email));
});

test('revisión: entra una sola vez por pedido, con 5 intentos, y vence', async () => {
  const { db, codigos } = await conCodigos({ revision: REVISION });
  // Sin pedir antes el código, el fijo no sirve.
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, REVISION.codigo), { resultado: 'vencido' });

  await codigos.pedir(REVISION.email);
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, REVISION.codigo), { resultado: 'ok' });
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, REVISION.codigo), { resultado: 'vencido' });

  await codigos.pedir(REVISION.email);
  for (let quedan = 4; quedan >= 1; quedan--) {
    assert.deepStrictEqual(await codigos.verificar(REVISION.email, '000000'), { resultado: 'incorrecto', quedan });
  }
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, '000000'), { resultado: 'agotado' });
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, REVISION.codigo), { resultado: 'vencido' });

  await codigos.pedir(REVISION.email);
  await db.query(`UPDATE codigos_email SET vence = now() - interval '1 second'`);
  assert.deepStrictEqual(await codigos.verificar(REVISION.email, REVISION.codigo), { resultado: 'vencido' });
});

test('revisión: el código fijo no sirve para otro email', async () => {
  const { codigos } = await conCodigos({ revision: REVISION });
  let ana = await codigos.pedir(ANA);
  while (ana.codigo === REVISION.codigo) ana = await codigos.pedir(ANA); // por si el azar dio justo ese
  assert.deepStrictEqual(await codigos.verificar(ANA, REVISION.codigo), { resultado: 'incorrecto', quedan: 4 });
});

test('revisión: mismos límites por email e IP; el tope diario de mails no la frena', async () => {
  const { codigos } = await conCodigos({ topeDia: 1, revision: REVISION });
  assert.ok((await codigos.pedir(ANA)).permitido);
  assert.deepStrictEqual(await codigos.pedir('beto@m.com'), { permitido: false, motivo: 'total' });
  for (let i = 0; i < 3; i++) assert.ok((await codigos.pedir(REVISION.email, { ip: '190.12.34.56' })).permitido);
  assert.deepStrictEqual(await codigos.pedir(REVISION.email), { permitido: false, motivo: 'email' });

  const otra = await conCodigos({ revision: REVISION });
  const ip = '190.12.34.57';
  for (let i = 0; i < 5; i++) assert.ok((await otra.codigos.pedir(`a${i}@m.com`, { ip })).permitido);
  assert.deepStrictEqual(await otra.codigos.pedir(REVISION.email, { ip }), { permitido: false, motivo: 'ip' });
});

test('revisión: sin configurar, ese email es uno más', async () => {
  const { codigos } = await conCodigos();
  const pedido = await codigos.pedir(REVISION.email);
  assert.strictEqual(pedido.sinMail, false);
});
