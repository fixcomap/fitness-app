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

// Valores de prueba: los reales solo están en Secret Manager.
const REVISION = { email: 'revision-prueba@m.com', codigo: '482913' };

async function conCuentas(prueba, { mailer = mailerFalso(), topeDia = 90, limites = {}, revision = null } = {}) {
  const { db, pool } = await poolDePrueba();
  const config = { activas: true, secreto: SECRETO, mail: { proveedor: 'consola', topeDia }, revision: { revision } };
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

test('pedir el código: desde una misma IP, al sexto en 15 minutos es 429 aunque cada email sea distinto', async () => {
  await conCuentas(async ({ post, mailer, db }) => {
    for (let i = 0; i < 5; i++) assert.strictEqual((await post('/auth/email/codigo', { email: `a${i}@m.com` })).status, 204);
    const r = await post('/auth/email/codigo', { email: 'nuevo@m.com' });
    assert.strictEqual(r.status, 429);
    assert.deepStrictEqual(r.body, { error: M.muchosCodigos, motivo: 'codigos' });
    assert.strictEqual(mailer.ultimo('nuevo@m.com'), undefined);
    // Cada envío quedó con el HMAC de la IP del pedido.
    const { rows } = await db.query('SELECT count(DISTINCT ip_hmac)::int AS ips, count(*)::int AS n FROM envios_email');
    assert.deepStrictEqual(rows[0], { ips: 1, n: 5 });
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

// ── Con sesión: ver la cuenta, cerrar sesión y borrar la cuenta ──

const { NO_AUTORIZADO } = require('../src/cuentas/sesiones');

// Entra con ese email (pide el código y lo usa) y devuelve { sesion, cuenta }.
async function entrar(post, mailer, email) {
  await post('/auth/email/codigo', { email });
  return (await post('/auth/email/entrar', { email, codigo: mailer.ultimo(email) })).body;
}
const con = (sesion) => ({ headers: { Authorization: `Bearer ${sesion}` } });

test('GET /cuenta: el email, los métodos y las sesiones abiertas de la cuenta de la sesión', async () => {
  await conCuentas(async ({ post, pedir, mailer }) => {
    const ana = await entrar(post, mailer, ANA);
    await entrar(post, mailer, ANA);
    const r = await pedir('GET', '/cuenta', con(ana.sesion));
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(
      { ...r.body, creada: undefined },
      { id: ana.cuenta.id, email: ANA, creada: undefined, metodos: ['email'], sesiones: 2 },
    );
  });
});

test('sin sesión o con una inválida: 401 en todas las rutas de cuenta', async () => {
  await conCuentas(async ({ pedir }) => {
    for (const [metodo, ruta] of [['GET', '/cuenta'], ['DELETE', '/cuenta'], ['DELETE', '/auth/sesion'], ['DELETE', '/auth/sesiones']]) {
      for (const opciones of [{}, con('basura'), con('a'.repeat(43))]) {
        const r = await pedir(metodo, ruta, opciones);
        assert.deepStrictEqual([r.status, r.body], [401, NO_AUTORIZADO], `${metodo} ${ruta}`);
      }
    }
  });
});

test('cerrar sesión: esa sesión deja de servir y las otras siguen', async () => {
  await conCuentas(async ({ post, pedir, mailer }) => {
    const celu1 = await entrar(post, mailer, ANA);
    const celu2 = await entrar(post, mailer, ANA);
    assert.strictEqual((await pedir('DELETE', '/auth/sesion', con(celu1.sesion))).status, 204);
    assert.strictEqual((await pedir('GET', '/cuenta', con(celu1.sesion))).status, 401);
    assert.strictEqual((await pedir('GET', '/cuenta', con(celu2.sesion))).status, 200);
  });
});

test('cerrar sesión en todos los celus: ninguna sirve más, y las de otra cuenta siguen', async () => {
  await conCuentas(async ({ post, pedir, mailer }) => {
    const celu1 = await entrar(post, mailer, ANA);
    const celu2 = await entrar(post, mailer, ANA);
    const beto = await entrar(post, mailer, 'beto@mail.com');
    const r = await pedir('DELETE', '/auth/sesiones', con(celu1.sesion));
    assert.deepStrictEqual([r.status, r.body], [200, { cerradas: 2 }]);
    assert.strictEqual((await pedir('GET', '/cuenta', con(celu1.sesion))).status, 401);
    assert.strictEqual((await pedir('GET', '/cuenta', con(celu2.sesion))).status, 401);
    assert.strictEqual((await pedir('GET', '/cuenta', con(beto.sesion))).status, 200);
  });
});

test('borrar cuenta: se borra todo lo de esa cuenta y nada de otra', async () => {
  await conCuentas(async ({ post, pedir, mailer, db }) => {
    const ana = await entrar(post, mailer, ANA);
    const otraDeAna = await entrar(post, mailer, ANA);
    const beto = await entrar(post, mailer, 'beto@mail.com');
    // El Premium que RevenueCat ató a cada cuenta (premium.js).
    for (const { cuenta } of [ana, beto]) {
      await db.query('INSERT INTO premium (cliente, activo, evento_ms) VALUES ($1, true, 1)', [cuenta.id]);
    }
    assert.strictEqual((await pedir('DELETE', '/cuenta', con(ana.sesion))).status, 204);

    const { rows: premium } = await db.query('SELECT cliente FROM premium');
    assert.deepStrictEqual(premium, [{ cliente: beto.cuenta.id }]);
    const cuantas = async (tabla, cuenta) =>
      (await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE ${tabla === 'cuentas' ? 'id' : 'cuenta'} = $1`, [cuenta])).rows[0].n;
    for (const tabla of ['cuentas', 'identidades', 'sesiones']) {
      assert.strictEqual(await cuantas(tabla, ana.cuenta.id), 0, tabla);
      assert.strictEqual(await cuantas(tabla, beto.cuenta.id), 1, tabla);
    }
    // Ninguna sesión de la cuenta borrada sirve, tampoco la del otro celu.
    assert.strictEqual((await pedir('GET', '/cuenta', con(otraDeAna.sesion))).status, 401);
    assert.strictEqual((await pedir('GET', '/cuenta', con(beto.sesion))).status, 200);

    // Volver a entrar con el mismo email crea una cuenta nueva, vacía.
    const deNuevo = await entrar(post, mailer, ANA);
    assert.strictEqual(deNuevo.cuenta.nueva, true);
    assert.notStrictEqual(deNuevo.cuenta.id, ana.cuenta.id);
  });
});

test('cuenta de revisión: entra con el código fijo sin que se mande ningún mail', async () => {
  await conCuentas(
    async ({ post, mailer }) => {
      assert.strictEqual((await post('/auth/email/codigo', { email: ' Revision-Prueba@M.com ' })).status, 204);
      assert.strictEqual(mailer.enviados.length, 0);
      const r = await post('/auth/email/entrar', { email: REVISION.email, codigo: REVISION.codigo });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.cuenta.email, REVISION.email);
      // Los demás siguen recibiendo su mail.
      assert.strictEqual((await post('/auth/email/codigo', { email: ANA })).status, 204);
      assert.match(mailer.ultimo(ANA), /^\d{6}$/);
    },
    { revision: REVISION },
  );
});

test('cuenta de revisión: con un código equivocado, igual que cualquiera', async () => {
  await conCuentas(
    async ({ post }) => {
      await post('/auth/email/codigo', { email: REVISION.email });
      const r = await post('/auth/email/entrar', { email: REVISION.email, codigo: '000000' });
      assert.deepStrictEqual([r.status, r.body], [400, { error: M.incorrecto(4), motivo: 'incorrecto', quedan: 4 }]);
    },
    { revision: REVISION },
  );
});

test('cuenta de revisión: borrarla deja la cuenta vacía y con el mismo id (el Premium regalado sigue)', async () => {
  await conCuentas(
    async ({ post, pedir, db }) => {
      const entrarRevision = async () => {
        await post('/auth/email/codigo', { email: REVISION.email });
        return (await post('/auth/email/entrar', { email: REVISION.email, codigo: REVISION.codigo })).body;
      };
      const antes = await entrarRevision();
      await db.query(
        `INSERT INTO copia_secciones (cuenta, seccion, version, datos, iv, clave_version, bytes)
         VALUES ($1, 'perfil', 1, $2, $3, 1, 1)`,
        [antes.cuenta.id, Buffer.from([0]), Buffer.alloc(12)],
      );
      // Como si también hubiera entrado con Google (mismo email).
      await db.query(`INSERT INTO identidades (cuenta, proveedor, sujeto) VALUES ($1, 'google', 'sub-de-prueba')`, [
        antes.cuenta.id,
      ]);
      // El Premium regalado que la API ya conoce (premium.js).
      await db.query('INSERT INTO premium (cliente, activo, evento_ms) VALUES ($1, true, 1)', [antes.cuenta.id]);
      assert.strictEqual((await pedir('DELETE', '/cuenta', con(antes.sesion))).status, 204);

      assert.strictEqual((await pedir('GET', '/cuenta', con(antes.sesion))).status, 401);
      const n = async (tabla) => (await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE cuenta = $1`, [antes.cuenta.id])).rows[0].n;
      assert.deepStrictEqual(
        [await n('copia_secciones'), await n('sesiones'), await n('identidades')],
        [0, 0, 0],
      );
      const { rows } = await db.query('SELECT count(*)::int AS n FROM cuentas WHERE id = $1', [antes.cuenta.id]);
      assert.strictEqual(rows[0].n, 1);
      const { rows: premium } = await db.query('SELECT cliente FROM premium');
      assert.deepStrictEqual(premium, [{ cliente: antes.cuenta.id }]);

      // Al volver a entrar: el mismo id y solo la identidad de email, creada de nuevo.
      const despues = await entrarRevision();
      assert.strictEqual(despues.cuenta.id, antes.cuenta.id);
      const { rows: identidades } = await db.query('SELECT proveedor FROM identidades WHERE cuenta = $1', [antes.cuenta.id]);
      assert.deepStrictEqual(identidades, [{ proveedor: 'email' }]);
    },
    { revision: REVISION },
  );
});

test('con la sesión de una cuenta no se ve ni se borra otra (aunque se mande su id)', async () => {
  await conCuentas(async ({ post, pedir, mailer }) => {
    const ana = await entrar(post, mailer, ANA);
    const beto = await entrar(post, mailer, 'beto@mail.com');
    const r = await pedir('GET', `/cuenta?id=${beto.cuenta.id}`, {
      headers: { Authorization: `Bearer ${ana.sesion}`, 'X-Cuenta': beto.cuenta.id },
    });
    assert.strictEqual(r.body.id, ana.cuenta.id);
    await pedir('DELETE', '/cuenta', {
      headers: { Authorization: `Bearer ${ana.sesion}`, 'Content-Type': 'application/json' },
      cuerpo: JSON.stringify({ cuenta: beto.cuenta.id }),
    });
    assert.strictEqual((await pedir('GET', '/cuenta', con(beto.sesion))).body.id, beto.cuenta.id);
  });
});

test('con las cuentas apagadas, /cuenta responde 503', async () => {
  await conApp({}, async (pedir) => {
    const r = await pedir('GET', '/cuenta');
    assert.deepStrictEqual([r.status, r.body], [503, { error: M.apagadas }]);
  });
});
