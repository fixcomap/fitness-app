// Rutas de las cuentas (login opcional): pedir el código por mail y entrar con él.
// auth: { codigos, mailer, sesiones, cuentas } (ver cuentas/), o null si las cuentas están apagadas (503).
// Las respuestas no dicen si un email ya tiene cuenta: pedir el código responde igual en los dos casos.
const express = require('express');
const { crearLimitador } = require('./limites');
const { normalizarEmail, leerCodigo } = require('./cuentas/codigos');
const { ErrorMail } = require('./cuentas/mail');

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
};

function crearRutasCuentas({ auth, limites }) {
  const router = express.Router();
  const limitador = crearLimitador(limites.auth);

  router.use('/auth', limitador, (_req, res, next) => {
    if (!auth) return res.status(503).json({ error: MENSAJES.apagadas });
    next();
  });

  // Pide un código. 204 si se mandó (exista o no la cuenta).
  router.post('/auth/email/codigo', async (req, res) => {
    const email = normalizarEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: MENSAJES.emailInvalido });
    if (!auth.mailer) return res.status(503).json({ error: MENSAJES.sinMail, motivo: 'mails' });

    const pedido = await auth.codigos.pedir(email);
    if (!pedido.permitido) {
      return pedido.motivo === 'email'
        ? res.status(429).json({ error: MENSAJES.muchosCodigos, motivo: 'codigos' })
        : res.status(503).json({ error: MENSAJES.sinMail, motivo: 'mails' });
    }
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

  return router;
}

module.exports = { MENSAJES_CUENTAS: MENSAJES, crearRutasCuentas };
