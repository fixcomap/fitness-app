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
// enviarCodigo: el mail con el código para entrar. enviar: cualquier otro mail, solo texto (los reportes de
// respuestas de la IA, ver reportes.js).
function crearMailer(config, { fetch: pedir = fetch, log = console.log } = {}) {
  if (config.proveedor === 'consola') {
    return {
      async enviarCodigo(email, codigo) {
        log(`[mail de desarrollo] código para ${email}: ${codigo}`);
      },
      async enviar({ para, asunto, texto }) {
        log(`[mail de desarrollo] para ${para}: ${asunto}\n${texto}`);
      },
    };
  }
  if (config.proveedor !== 'resend') return null;

  async function mandar(cuerpo) {
    let res;
    try {
      res = await pedir(URL_RESEND, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.clave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: config.remitente, ...cuerpo }),
        signal: AbortSignal.timeout(ESPERA_MS),
      });
    } catch (error) {
      throw new ErrorMail('falla', `Resend no respondió: ${error.name}`);
    }
    if (res.ok) return;
    if (res.status === 429) throw new ErrorMail('sinCupo', 'Resend: sin cupo de mails');
    const detalle = await detalleError(res, config.clave);
    throw new ErrorMail('falla', `Resend respondió ${res.status}${detalle ? `: ${detalle}` : ''}`);
  }

  return {
    async enviarCodigo(email, codigo, { minutos = 10 } = {}) {
      const { asunto, texto, html } = textoMail(codigo, minutos);
      await mandar({ to: [email], subject: asunto, text: texto, html });
    },
    async enviar({ para, asunto, texto }) {
      await mandar({ to: [para], subject: asunto, text: texto });
    },
  };
}

const MAX_DETALLE = 300;

// El name y el message del error de Resend ({ statusCode, name, message }), para el log. Sin direcciones de mail
// (el message puede traer la del destinatario o la del remitente) ni la clave. '' si el cuerpo no es ese JSON.
async function detalleError(res, clave) {
  let cuerpo;
  try {
    cuerpo = await res.json();
  } catch {
    return '';
  }
  const texto = (v) => (typeof v === 'string' ? v : '');
  const detalle = [texto(cuerpo?.name), texto(cuerpo?.message)].filter(Boolean).join(': ');
  return limpiar(detalle, clave).slice(0, MAX_DETALLE);
}

function limpiar(texto, clave) {
  let limpio = texto.replace(/[^\s<>()"',;:]+@[^\s<>()"',;:]+/g, '[email]').replace(/\bre_[A-Za-z0-9_]+/g, '[clave]');
  if (clave) limpio = limpio.split(clave).join('[clave]');
  return limpio;
}

module.exports = { URL_RESEND, ErrorMail, textoMail, crearMailer };
