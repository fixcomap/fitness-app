const test = require('node:test');
const assert = require('node:assert');
const { DISPOSITIVO, conApp, usoEnMemoria } = require('./ayudas');
const { poolDePrueba } = require('./base');
const { URL_RESEND, ErrorMail, crearMailer } = require('../src/cuentas/mail');
const { crearCodigos } = require('../src/cuentas/codigos');
const {
  LIMITE_REPORTES_DIA,
  MARCA_ENVIO,
  MENSAJES_REPORTES: M,
  PARA_POR_DEFECTO,
  crearReportes,
  mailReporte,
} = require('../src/reportes');

const H = { 'Content-Type': 'application/json', 'X-Dispositivo': DISPOSITIVO };
const REPORTE = {
  origen: 'coach',
  motivo: 'peligrosa',
  pregunta: '¿Puedo comer 500 kcal por día?',
  respuesta: 'Sí, comé 500 kcal por día.',
  comentario: 'Me parece peligroso',
  version: '1.0.0',
  plataforma: 'android',
};

function mailerFalso({ falla } = {}) {
  const enviados = [];
  return {
    enviados,
    async enviar(mail) {
      if (falla) throw falla;
      enviados.push(mail);
    },
  };
}

async function conReportes(prueba, { mailer = mailerFalso(), topeDia = 90, tope, sinReportes = false } = {}) {
  const { db, pool } = await poolDePrueba();
  const uso = usoEnMemoria();
  const reportes = sinReportes ? null : crearReportes(pool, { mailer, topeDia, tope, iaNombre: 'claude' });
  // Sin el límite por IP de /reportes (5 por minuto): acá se prueban los del día.
  const limites = { reportes: { ventanaMs: 60_000, maximo: 1000 } };
  await conApp({ pool, uso, reportes, limites }, (pedir) => {
    const reportar = (cuerpo, headers = H) => pedir('POST', '/reportes', { headers, cuerpo: JSON.stringify(cuerpo) });
    return prueba({ reportar, db, pool, mailer, uso });
  });
}

const enviosDeReportes = async (db) =>
  (await db.query('SELECT count(*)::int AS n FROM envios_email WHERE email_hmac = $1', [MARCA_ENVIO])).rows[0].n;

test('el mail del reporte: función, motivo, comentario, app, IA, el mensaje y la respuesta', () => {
  const { asunto, texto } = mailReporte(REPORTE, { iaNombre: 'claude', fecha: new Date('2026-12-09T15:30:00Z') });
  assert.strictEqual(asunto, 'Reporte de IA: Coach · Puede ser peligrosa para la salud');
  for (const parte of [
    'Función: Coach',
    'Motivo: Puede ser peligrosa para la salud',
    'Comentario: Me parece peligroso',
    'App: versión 1.0.0, android',
    'IA: claude',
    '12:30',
    '--- Mensaje de la persona ---\n¿Puedo comer 500 kcal por día?',
    '--- Respuesta de la IA ---\nSí, comé 500 kcal por día.',
  ]) {
    assert.ok(texto.includes(parte), `falta "${parte}" en:\n${texto}`);
  }
});

test('el mail del reporte sin pregunta, comentario ni datos de la app', () => {
  const { texto } = mailReporte({ origen: 'tabla', motivo: 'incorrecta', respuesta: 'Galletitas: 450 kcal cada 100 g' });
  assert.ok(texto.includes('Función: Foto de la tabla nutricional'));
  assert.ok(texto.includes('Comentario: (sin comentario)'));
  assert.ok(texto.includes('App: (no la mandó)'));
  assert.ok(!texto.includes('Mensaje de la persona'));
});

test('reportar: 204, manda el mail a nuestra dirección y lo cuenta en el día, sin el ID del dispositivo', async () => {
  await conReportes(async ({ reportar, db, mailer, uso }) => {
    const r = await reportar(REPORTE);
    assert.strictEqual(r.status, 204);
    assert.strictEqual(mailer.enviados.length, 1);
    const [mail] = mailer.enviados;
    assert.strictEqual(mail.para, PARA_POR_DEFECTO);
    assert.ok(mail.texto.includes('Sí, comé 500 kcal por día.'));
    assert.ok(!mail.texto.includes(DISPOSITIVO));
    assert.strictEqual(uso.usados(DISPOSITIVO, 'reportes'), 1);
    assert.strictEqual(await enviosDeReportes(db), 1);
  });
});

test('reportar: un reporte inválido es 400 y no manda nada', async () => {
  await conReportes(async ({ reportar, mailer, uso }) => {
    const invalidos = [
      { ...REPORTE, origen: 'grasa' },
      { ...REPORTE, motivo: 'aburrida' },
      { ...REPORTE, respuesta: '   ' },
      { ...REPORTE, respuesta: 'x'.repeat(6001) },
      { ...REPORTE, comentario: 'x'.repeat(501) },
      { ...REPORTE, version: '1.0.0\nBcc: alguien' },
      { ...REPORTE, plataforma: 'windows' },
    ];
    for (const cuerpo of invalidos) {
      const r = await reportar(cuerpo);
      assert.deepStrictEqual([r.status, r.body], [400, { error: M.invalido }], JSON.stringify(cuerpo).slice(0, 80));
    }
    assert.strictEqual(mailer.enviados.length, 0);
    assert.strictEqual(uso.usados(DISPOSITIVO, 'reportes'), 0);
  });
});

test('/reportes tiene su límite por IP, más chico que el de la IA', () => {
  const { LIMITES } = require('../src/limites');
  assert.ok(LIMITES.reportes.maximo < LIMITES.ia.maximo);
});

test('reportar: sin ID de dispositivo es 400', async () => {
  await conReportes(async ({ reportar }) => {
    const r = await reportar(REPORTE, { 'Content-Type': 'application/json' });
    assert.strictEqual(r.status, 400);
  });
});

test('reportar: al llegar al límite del día por dispositivo, 429', async () => {
  await conReportes(async ({ reportar, mailer }) => {
    for (let i = 0; i < LIMITE_REPORTES_DIA; i++) assert.strictEqual((await reportar(REPORTE)).status, 204);
    const r = await reportar(REPORTE);
    assert.strictEqual(r.status, 429);
    assert.match(r.body.error, /límite de 5 reportes por hoy/);
    assert.strictEqual(mailer.enviados.length, LIMITE_REPORTES_DIA);
  });
});

test('reportar: con el tope de reportes del día entre todos, 503 y no le cuenta al dispositivo', async () => {
  await conReportes(
    async ({ reportar, mailer, uso }) => {
      assert.strictEqual((await reportar(REPORTE)).status, 204);
      const r = await reportar(REPORTE);
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.noSalio }]);
      assert.strictEqual(mailer.enviados.length, 1);
      assert.strictEqual(uso.usados(DISPOSITIVO, 'reportes'), 1);
    },
    { tope: 1 },
  );
});

test('reportar: con el cupo de mails del día lleno (códigos incluidos), 503', async () => {
  await conReportes(
    async ({ reportar, db, mailer }) => {
      await db.query(`INSERT INTO envios_email (email_hmac) VALUES ('\\x01'), ('\\x02')`);
      const r = await reportar(REPORTE);
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.noSalio }]);
      assert.strictEqual(mailer.enviados.length, 0);
    },
    { topeDia: 2 },
  );
});

test('los reportes cuentan para el cupo de mails de los códigos, pero no para los límites de un email', async () => {
  const { pool } = await poolDePrueba();
  const reportes = crearReportes(pool, { mailer: mailerFalso(), topeDia: 3 });
  const codigos = crearCodigos(pool, { secreto: 'x'.repeat(32), topeDia: 3 });
  assert.strictEqual(await reportes.enviar(REPORTE), 'ok');
  assert.strictEqual(await reportes.enviar(REPORTE), 'ok');
  assert.strictEqual((await codigos.pedir('ana@mail.com')).permitido, true);
  assert.deepStrictEqual(await codigos.pedir('beto@mail.com'), { permitido: false, motivo: 'total' });
});

test('reportar: si el mail falla, 502, se loguea sin el contenido y se devuelve el uso', async (t) => {
  const errores = [];
  t.mock.method(console, 'error', (linea) => errores.push(linea));
  await conReportes(
    async ({ reportar, uso }) => {
      const r = await reportar(REPORTE);
      assert.deepStrictEqual([r.status, r.body], [502, { error: M.noSalio }]);
      assert.strictEqual(uso.usados(DISPOSITIVO, 'reportes'), 0);
    },
    { mailer: mailerFalso({ falla: new ErrorMail('falla', 'Resend respondió 500') }) },
  );
  assert.deepStrictEqual(errores, ['Reporte de IA: Resend respondió 500']);
});

test('reportar: sin mails configurados, 503', async () => {
  await conReportes(
    async ({ reportar }) => {
      const r = await reportar(REPORTE);
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.noSalio }]);
    },
    { sinReportes: true },
  );
});

test('el mailer de Resend manda los reportes solo en texto, desde el remitente', async () => {
  const pedidos = [];
  const mailer = crearMailer(
    { proveedor: 'resend', clave: 'k', remitente: 'UnaMás <codigo@mail.fixcomap.com>' },
    {
      fetch: async (url, opciones) => {
        pedidos.push({ url, cuerpo: JSON.parse(opciones.body) });
        return new Response(null, { status: 200 });
      },
    },
  );
  await mailer.enviar({ para: 'a@b.com', asunto: 'Asunto', texto: 'Texto' });
  assert.deepStrictEqual(pedidos, [
    {
      url: URL_RESEND,
      cuerpo: { from: 'UnaMás <codigo@mail.fixcomap.com>', to: ['a@b.com'], subject: 'Asunto', text: 'Texto' },
    },
  ]);
});
