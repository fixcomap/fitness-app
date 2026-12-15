// Rutas de las cuentas (login opcional): pedir el código por mail y entrar con él, ver la cuenta, cerrar sesión
// y borrar la cuenta. Las que necesitan sesión sacan la cuenta solo de ella (exigirSesion), nunca del pedido.
// auth: { codigos, mailer, sesiones, cuentas } (ver cuentas/), o null si las cuentas están apagadas (503).
// Las respuestas no dicen si un email ya tiene cuenta: pedir el código responde igual en los dos casos.
const express = require('express');
const { crearLimitador } = require('./limites');
const { normalizarEmail, leerCodigo } = require('./cuentas/codigos');
const { ErrorTokenGoogle } = require('./cuentas/google');
const { ErrorMail } = require('./cuentas/mail');
const { exigirSesion, NO_AUTORIZADO } = require('./cuentas/sesiones');

const MENSAJES = {
  apagadas: 'Las cuentas no están disponibles en este momento. Podés seguir usando la app sin cuenta.',
  emailInvalido: 'Ese email no es válido.',
  codigoInvalido: 'El código tiene 6 números.',
  // Tope diario de mails, Resend sin cupo o cualquier falla al mandar: el mismo mensaje.
  sinMail: 'No pudimos mandarte el código ahora, probá en un rato.',
  muchosCodigos: 'Pediste muchos códigos. Esperá unos minutos y probá de nuevo.',
  incorrecto: (quedan) => `El código no es correcto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.`,
  agotado: 'Te equivocaste demasiadas veces. Pedí un código nuevo.',
  vencido: 'El código venció o ya se usó. Pedí uno nuevo.',
  sinGoogle: 'Entrar con Google no está disponible en este momento. Podés entrar con tu email.',
  googleInvalido: 'No pudimos verificar tu cuenta de Google. Probá de nuevo.',
  googleSinEmail: 'Tu cuenta de Google no tiene un email verificado. Entrá con tu email.',
};

function crearRutasCuentas({ auth, limites }) {
  const router = express.Router();
  const limitador = crearLimitador(limites.auth);

  const prendidas = (_req, res, next) => {
    if (!auth) return res.status(503).json({ error: MENSAJES.apagadas });
    next();
  };
  router.use('/auth', limitador, prendidas);
  router.use('/cuenta', prendidas);
  const conSesion = (req, res, next) => exigirSesion(auth.sesiones)(req, res, next);

  // Cómo se puede entrar: la app muestra "Entrar con Google" solo si está, con el client ID web que le pide a
  // Google para el ID token (no es secreto).
  router.get('/auth/metodos', (_req, res) => {
    res.json({ email: !!auth.mailer, google: auth.google ? { clienteWeb: auth.google.clienteWeb } : null });
  });

  // Entra con el ID token de Google: crea la cuenta si no existía (o suma Google a la del mismo email) y abre
  // una sesión, como entrar con el código.
  router.post('/auth/google', async (req, res) => {
    if (!auth.google) return res.status(503).json({ error: MENSAJES.sinGoogle, motivo: 'google' });
    let usuario;
    try {
      usuario = await auth.google.verificar(req.body?.idToken);
    } catch (error) {
      if (!(error instanceof ErrorTokenGoogle)) throw error;
      return res.status(401).json({ error: MENSAJES.googleInvalido, motivo: 'token' });
    }
    if (!usuario.email) return res.status(400).json({ error: MENSAJES.googleSinEmail, motivo: 'email' });

    const cuenta = await auth.cuentas.entrarConGoogle(usuario);
    const sesion = await auth.sesiones.abrir(cuenta.id, req.body?.nombreCelu);
    res.json({ sesion: sesion.token, vence: sesion.vence, cuenta });
  });

  // Pide un código. 204 si se mandó (exista o no la cuenta).
  router.post('/auth/email/codigo', async (req, res) => {
    const email = normalizarEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: MENSAJES.emailInvalido });
    if (!auth.mailer) return res.status(503).json({ error: MENSAJES.sinMail, motivo: 'mails' });

    // req.ip: la IP del cliente que pone el frontal de Cloud Run (ver SALTOS_PROXY en limites.js).
    const pedido = await auth.codigos.pedir(email, { ip: req.ip });
    if (!pedido.permitido) {
      return pedido.motivo === 'email' || pedido.motivo === 'ip'
        ? res.status(429).json({ error: MENSAJES.muchosCodigos, motivo: 'codigos' })
        : res.status(503).json({ error: MENSAJES.sinMail, motivo: 'mails' });
    }
    // La cuenta de revisión de las tiendas entra con su código fijo: no se manda nada y responde igual.
    if (pedido.sinMail) return res.status(204).end();
    try {
      await auth.mailer.enviarCodigo(email, pedido.codigo);
    } catch (error) {
      if (!(error instanceof ErrorMail)) throw error;
      console.error(`Mail del código: ${error.message}`);
      return res.status(503).json({ error: MENSAJES.sinMail, motivo: 'mails' });
    }
    res.status(204).end();
  });

  // Entra con el código: crea la cuenta si no existía y abre una sesión.
  router.post('/auth/email/entrar', async (req, res) => {
    const email = normalizarEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: MENSAJES.emailInvalido });
    const codigo = leerCodigo(req.body?.codigo);
    if (!codigo) return res.status(400).json({ error: MENSAJES.codigoInvalido });

    const verificado = await auth.codigos.verificar(email, codigo);
    if (verificado.resultado !== 'ok') {
      const { resultado, quedan } = verificado;
      const error = resultado === 'incorrecto' ? MENSAJES.incorrecto(quedan) : MENSAJES[resultado];
      return res.status(400).json({ error, motivo: resultado, ...(quedan !== undefined && { quedan }) });
    }

    const cuenta = await auth.cuentas.entrarConEmail(email);
    const sesion = await auth.sesiones.abrir(cuenta.id, req.body?.nombreCelu);
    res.json({ sesion: sesion.token, vence: sesion.vence, cuenta });
  });

  // Cerrar sesión en este celu.
  router.delete('/auth/sesion', conSesion, async (req, res) => {
    await auth.sesiones.cerrar(req.cuenta, req.sesion);
    res.status(204).end();
  });

  // Cerrar sesión en todos los celus (también en este).
  router.delete('/auth/sesiones', conSesion, async (req, res) => {
    const cerradas = await auth.sesiones.cerrarTodas(req.cuenta);
    res.json({ cerradas });
  });

  router.get('/cuenta', conSesion, async (req, res) => {
    const cuenta = await auth.cuentas.ver(req.cuenta);
    if (!cuenta) return res.status(401).json(NO_AUTORIZADO);
    res.json(cuenta);
  });

  // "Borrar cuenta": todo lo de la cuenta en el servidor, sus sesiones incluidas. El uso diario del dispositivo
  // se borra aparte con DELETE /usuario, como en "Borrar mis datos".
  router.delete('/cuenta', conSesion, async (req, res) => {
    await auth.cuentas.borrar(req.cuenta);
    res.status(204).end();
  });

  return router;
}

module.exports = { MENSAJES_CUENTAS: MENSAJES, crearRutasCuentas };
