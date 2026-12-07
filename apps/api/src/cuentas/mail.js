// El mail con el código para entrar. Con Resend (su API REST, sin SDK) o, en desarrollo, por consola.
// Nunca se loguea el email ni el código salvo con el proveedor consola, que es solo para desarrollo.

const URL_RESEND = 'https://api.resend.com/emails';
const ESPERA_MS = 10_000;

// sinCupo: Resend dice que se llegó a la cuota (429). falla: cualquier otro problema al mandar.
class ErrorMail extends Error {
  constructor(tipo, mensaje) {
    super(mensaje);
    this.name = 'ErrorMail';
    this.tipo = tipo;
  }
}

function textoMail(codigo, minutos) {
  return {
    asunto: `Tu código de UnaMás: ${codigo}`,
    texto:
      `Tu código para entrar a UnaMás es ${codigo}.\n\n` +
      `Vence en ${minutos} minutos y sirve una sola vez.\n\n` +
      'Si no lo pediste, ignorá este mail: nadie puede entrar a tu cuenta sin el código.',
    html:
      `<p>Tu código para entrar a UnaMás es:</p>` +
      `<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${codigo}</p>` +
      `<p>Vence en ${minutos} minutos y sirve una sola vez.</p>` +
      '<p>Si no lo pediste, ignorá este mail: nadie puede entrar a tu cuenta sin el código.</p>',
  };
}

// config: la de cuentas.mail (config.js). fetch y log se pasan para los tests.
function crearMailer(config, { fetch: pedir = fetch, log = console.log } = {}) {
  if (config.proveedor === 'consola') {
    return {
      async enviarCodigo(email, codigo) {
        log(`[mail de desarrollo] código para ${email}: ${codigo}`);
      },
    };
  }
  if (config.proveedor !== 'resend') return null;

  return {
    async enviarCodigo(email, codigo, { minutos = 10 } = {}) {
      const { asunto, texto, html } = textoMail(codigo, minutos);
      let res;
      try {
        res = await pedir(URL_RESEND, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.clave}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: config.remitente, to: [email], subject: asunto, text: texto, html }),
          signal: AbortSignal.timeout(ESPERA_MS),
        });
      } catch (error) {
        throw new ErrorMail('falla', `Resend no respondió: ${error.name}`);
      }
      if (res.ok) return;
      if (res.status === 429) throw new ErrorMail('sinCupo', 'Resend: sin cupo de mails');
      throw new ErrorMail('falla', `Resend respondió ${res.status}`);
    },
  };
}

module.exports = { URL_RESEND, ErrorMail, textoMail, crearMailer };
