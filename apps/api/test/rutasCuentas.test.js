const test = require('node:test');
const assert = require('node:assert');
const { conApp } = require('./ayudas');
const { poolDePrueba } = require('./base');
const { crearAuth, crearLimpiezaCuentas } = require('../src/cuentas');
const { ErrorMail } = require('../src/cuentas/mail');
const { MENSAJES_CUENTAS: M } = require('../src/rutasCuentas');
const { LIMITES } = require('../src/limites');

const SECRETO = 'x'.repeat(32);
const ANA = 'ana@mail.com';
const JSON_H = { 'Content-Type': 'application/json' };

// Un mailer de mentira que guarda los códigos (o falla como se le pida).
function mailerFalso({ falla } = {}) {
  const enviados = [];
  return {
    enviados,
    ultimo: (email) => enviados.filter((e) => e.email === email).at(-1)?.codigo,
    async enviarCodigo(email, codigo) {
      if (falla) throw falla;
      enviados.push({ email, codigo });
    },
  };
}

async function conCuentas(prueba, { mailer = mailerFalso(), topeDia = 90, limites = {} } = {}) {
  const { db, pool } = await poolDePrueba();
  const config = { activas: true, secreto: SECRETO, mail: { proveedor: 'consola', topeDia } };
  const auth = { ...crearAuth(pool, config), mailer };
  await conApp({ pool, auth, limites }, (pedir) => {
    const post = (ruta, cuerpo) => pedir('POST', ruta, { headers: JSON_H, cuerpo: JSON.stringify(cuerpo) });
    return prueba({ post, pedir, db, mailer, auth });
  });
}

test('pedir el código: 204 y llega el mail, exista o no la cuenta', async () => {
  await conCuentas(async ({ post, mailer }) => {
    const r = await post('/auth/email/codigo', { email: ' Ana@Mail.com ' });
    assert.strictEqual(r.status, 204);
    assert.match(mailer.ultimo(ANA), /^\d{6}$/);
  });
});

test('pedir el código: email inválido es 400 y no manda nada', async () => {
  await conCuentas(async ({ post, mailer }) => {
    for (const cuerpo of [{ email: 'ana' }, {}, { email: 42 }]) {
      const r = await post('/auth/email/codigo', cuerpo);
      assert.deepStrictEqual([r.status, r.body], [400, { error: M.emailInvalido }]);
    }
    assert.strictEqual(mailer.enviados.length, 0);
  });
});

test('entrar: con el código correcto crea la cuenta y abre una sesión', async () => {
  await conCuentas(async ({ post, mailer, db, auth }) => {
    await post('/auth/email/codigo', { email: ANA });
    const r = await post('/auth/email/entrar', { email: 'ANA@mail.com', codigo: mailer.ultimo(ANA), nombreCelu: 'Moto' });
    assert.strictEqual(r.status, 200);
    assert.match(r.body.sesion, /^[A-Za-z0-9_-]{43}$/);
    assert.strictEqual(r.body.cuenta.email, ANA);
    assert.strictEqual(r.body.cuenta.nueva, true);
    assert.ok(r.body.vence);
    // La sesión sirve y es de esa cuenta.
    assert.deepStrictEqual((await auth.sesiones.validar(r.body.sesion)).cuenta, r.body.cuenta.id);
    const { rows } = await db.query('SELECT proveedor, sujeto FROM identidades');
    assert.deepStrictEqual(rows, [{ proveedor: 'email', sujeto: ANA }]);
  });
});

test('entrar de nuevo con el mismo email: misma cuenta, no nueva, y otra sesión', async () => {
  await conCuentas(async ({ post, mailer, db }) => {
    const entrar = async () => {
      await post('/auth/email/codigo', { email: ANA });
      return (await post('/auth/email/entrar', { email: ANA, codigo: mailer.ultimo(ANA) })).body;
    };
    const una = await entrar();
    const otra = await entrar();
    assert.strictEqual(otra.cuenta.id, una.cuenta.id);
    assert.strictEqual(otra.cuenta.nueva, false);
    assert.notStrictEqual(otra.sesion, una.sesion);
    assert.strictEqual((await db.query('SELECT count(*)::int AS n FROM cuentas')).rows[0].n, 1);
    assert.strictEqual((await db.query('SELECT count(*)::int AS n FROM identidades')).rows[0].n, 1);
  });
});

test('entrar: código incorrecto, agotado y vencido, con su mensaje', async () => {
  await conCuentas(async ({ post, mailer, db }) => {
    await post('/auth/email/codigo', { email: ANA });
    const bueno = mailer.ultimo(ANA);
    const malo = bueno === '000000' ? '000001' : '000000';
    const entrar = (codigo) => post('/auth/email/entrar', { email: ANA, codigo });

    assert.deepStrictEqual((await entrar(malo)).body, { error: 'El código no es correcto. Te quedan 4 intentos.', motivo: 'incorrecto', quedan: 4 });
    for (let i = 0; i < 2; i++) await entrar(malo);
    assert.deepStrictEqual((await entrar(malo)).body, { error: 'El código no es correcto. Te queda 1 intento.', motivo: 'incorrecto', quedan: 1 });
    const agotado = await entrar(malo);
    assert.deepStrictEqual([agotado.status, agotado.body], [400, { error: M.agotado, motivo: 'agotado' }]);
    assert.deepStrictEqual((await entrar(bueno)).body, { error: M.vencido, motivo: 'vencido' });

    await post('/auth/email/codigo', { email: ANA });
    await db.query(`UPDATE codigos_email SET vence = now() - interval '1 second'`);
    assert.deepStrictEqual((await entrar(mailer.ultimo(ANA))).body, { error: M.vencido, motivo: 'vencido' });
    assert.strictEqual((await db.query('SELECT count(*)::int AS n FROM cuentas')).rows[0].n, 0);
  });
});

test('entrar: sin email o sin un código de 6 números es 400', async () => {
  await conCuentas(async ({ post }) => {
    assert.deepStrictEqual((await post('/auth/email/entrar', { codigo: '123456' })).body, { error: M.emailInvalido });
    assert.deepStrictEqual((await post('/auth/email/entrar', { email: ANA, codigo: '12' })).body, { error: M.codigoInvalido });
  });
});

test('muchos códigos para el mismo email: 429 con un mensaje claro', async () => {
  await conCuentas(async ({ post, mailer }) => {
    for (let i = 0; i < 3; i++) assert.strictEqual((await post('/auth/email/codigo', { email: ANA })).status, 204);
    const r = await post('/auth/email/codigo', { email: ANA });
    assert.deepStrictEqual([r.status, r.body], [429, { error: M.muchosCodigos, motivo: 'codigos' }]);
    assert.strictEqual(mailer.enviados.length, 3);
  });
});

test('tope diario de mails: "No pudimos mandarte el código ahora, probá en un rato"', async () => {
  await conCuentas(
    async ({ post }) => {
      assert.strictEqual((await post('/auth/email/codigo', { email: 'a@m.com' })).status, 204);
      const r = await post('/auth/email/codigo', { email: 'b@m.com' });
      assert.deepStrictEqual([r.status, r.body], [503, { error: 'No pudimos mandarte el código ahora, probá en un rato.', motivo: 'mails' }]);
    },
    { topeDia: 1 },
  );
});

test('si Resend no tiene cupo o falla, el mismo mensaje (y el error sin el email en el log)', async () => {
  for (const falla of [new ErrorMail('sinCupo', 'Resend: sin cupo de mails'), new ErrorMail('falla', 'Resend respondió 500')]) {
    const logs = [];
    const original = console.error;
    console.error = (l) => logs.push(String(l));
    try {
      await conCuentas(
        async ({ post }) => {
          const r = await post('/auth/email/codigo', { email: ANA });
          assert.deepStrictEqual([r.status, r.body], [503, { error: M.sinMail, motivo: 'mails' }]);
        },
        { mailer: mailerFalso({ falla }) },
      );
    } finally {
      console.error = original;
    }
    assert.ok(logs.length > 0 && logs.every((l) => !l.includes(ANA)));
  }
});

test('sin proveedor de mail: 503 con el mismo mensaje', async () => {
  await conCuentas(
    async ({ post }) => {
      const r = await post('/auth/email/codigo', { email: ANA });
      assert.deepStrictEqual([r.status, r.body], [503, { error: M.sinMail, motivo: 'mails' }]);
    },
    { mailer: null },
  );
});

test('con las cuentas apagadas, las rutas de /auth responden 503 y la app sigue', async () => {
  await conApp({}, async (pedir) => {
    const r = await pedir('POST', '/auth/email/codigo', { headers: JSON_H, cuerpo: JSON.stringify({ email: ANA }) });
    assert.deepStrictEqual([r.status, r.body], [503, { error: M.apagadas }]);
    assert.strictEqual((await pedir('GET', '/vivo')).status, 200);
  });
});

test('límite por IP en /auth: 10 por minuto', async () => {
  assert.deepStrictEqual(LIMITES.auth, { ventanaMs: 60_000, maximo: 10 });
  await conCuentas(
    async ({ post }) => {
      assert.strictEqual((await post('/auth/email/entrar', { email: ANA, codigo: '1' })).status, 400);
      assert.strictEqual((await post('/auth/email/entrar', { email: ANA, codigo: '1' })).status, 400);
      assert.strictEqual((await post('/auth/email/entrar', { email: ANA, codigo: '1' })).status, 429);
    },
    { limites: { auth: { ventanaMs: 60_000, maximo: 2 } } },
  );
});

test('limpieza: borra sesiones, códigos y envíos vencidos, y deja lo vigente', async () => {
  const { db, pool } = await poolDePrueba();
  const auth = crearAuth(pool, { activas: true, secreto: SECRETO, mail: { proveedor: null, topeDia: 90 } });
  const { id } = await auth.cuentas.entrarConEmail(ANA);
  const vieja = await auth.sesiones.abrir(id);
  const vigente = await auth.sesiones.abrir(id);
  await db.query(`UPDATE sesiones SET vence = now() - interval '1 second' WHERE id = $1`, [vieja.id]);
  await auth.codigos.pedir(ANA);
  await auth.codigos.pedir('beto@mail.com');
  await db.query(`UPDATE codigos_email SET vence = now() - interval '1 second' WHERE ctid = (SELECT min(ctid) FROM codigos_email)`);
  await db.query(`UPDATE envios_email SET enviado = now() - interval '25 hours' WHERE ctid = (SELECT min(ctid) FROM envios_email)`);

  assert.deepStrictEqual(await crearLimpiezaCuentas(pool)(), { sesiones: 1, codigos: 1, envios: 1 });
  assert.ok(await auth.sesiones.validar(vigente.token));
  assert.strictEqual((await db.query('SELECT count(*)::int AS n FROM codigos_email')).rows[0].n, 1);
});

test('el límite de /auth es por la IP real del usuario (la que agrega el balanceador de Cloud Run)', async () => {
  await conCuentas(
    async ({ pedir }) => {
      const entrar = (xff) =>
        pedir('POST', '/auth/email/entrar', {
          headers: { ...JSON_H, 'X-Forwarded-For': xff },
          cuerpo: JSON.stringify({ email: ANA, codigo: '1' }),
        });
      // Dos usuarios detrás del mismo balanceador: cada uno con su propio límite.
      assert.strictEqual((await entrar('203.0.113.1')).status, 400);
      assert.strictEqual((await entrar('203.0.113.1')).status, 400);
      assert.strictEqual((await entrar('203.0.113.1')).status, 429);
      assert.strictEqual((await entrar('203.0.113.2')).status, 400);
      // Inventar IPs al principio de X-Forwarded-For no saltea el límite: cuenta la última, la que puso Google.
      assert.strictEqual((await entrar('198.51.100.7, 203.0.113.1')).status, 429);
      assert.strictEqual((await entrar('198.51.100.8, 203.0.113.1')).status, 429);
    },
    { limites: { auth: { ventanaMs: 60_000, maximo: 2 } } },
  );
});
