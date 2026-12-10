// "Reportar respuesta": quien usa la app marca una respuesta de la IA (del coach, de la foto del plato, de la
// comida dicha o de la foto de la tabla nutricional) y nos llega por mail, sin salir de la app (lo pide la
// política de Google Play sobre contenido generado con IA).
//
// El mail lleva solo lo necesario para revisarla: qué función, el motivo, el comentario, la respuesta de la IA
// (y, en el coach, el mensaje que la generó), la versión de la app y el tipo de celu. Nunca fotos ni el ID del
// dispositivo. Acá no se guarda nada: solo se cuentan los reportes (por dispositivo en uso_diario y entre todos
// en envios_email, con los códigos para entrar, porque comparten el cupo diario de mails de Resend).
const express = require('express');
const { z } = require('zod');
const { crearLimitador } = require('./limites');
const { exigirDispositivo, respuestaLimiteDiario } = require('./uso');

const LIMITE_REPORTES_DIA = 5; // por dispositivo
const TOPE_REPORTES_DIA = 15; // entre todos: así los reportes nunca se comen el cupo de los códigos para entrar
const PARA_POR_DEFECTO = 'elias@fixcomap.com'; // el contacto de la política de privacidad
// La marca de los reportes en envios_email.email_hmac: no es el HMAC de ningún email, así que no cuenta para los
// límites por email de los códigos, solo para el total del día.
const MARCA_ENVIO = Buffer.from('reporte');

const ORIGENES = {
  coach: 'Coach',
  foto: 'Foto del plato',
  texto: 'Decilo con IA',
  tabla: 'Foto de la tabla nutricional',
};
const MOTIVOS = {
  ofensiva: 'Es ofensiva o inapropiada',
  peligrosa: 'Puede ser peligrosa para la salud',
  incorrecta: 'Está mal o no tiene sentido',
  otra: 'Otra cosa',
};
const LARGOS = { respuesta: 6000, pregunta: 2000, comentario: 500 };

const opcional = (maximo) =>
  z
    .string()
    .trim()
    .max(maximo)
    .optional()
    .transform((t) => t || undefined);

const esquemaReporte = z.object({
  origen: z.enum(Object.keys(ORIGENES)),
  motivo: z.enum(Object.keys(MOTIVOS)),
  respuesta: z.string().trim().min(1).max(LARGOS.respuesta),
  pregunta: opcional(LARGOS.pregunta),
  comentario: opcional(LARGOS.comentario),
  version: z
    .string()
    .regex(/^[0-9A-Za-z.+-]{1,20}$/)
    .optional(),
  plataforma: z.enum(['android', 'ios']).optional(),
});

const MENSAJES_REPORTES = {
  invalido: 'Reporte inválido',
  noSalio: 'No pudimos mandar el reporte ahora. Probá más tarde.',
};

function fechaArgentina(fecha) {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(fecha);
}

// El mail del reporte, solo texto. Función pura.
function mailReporte(reporte, { iaNombre = null, fecha = new Date() } = {}) {
  const { origen, motivo, respuesta, pregunta, comentario, version, plataforma } = reporte;
  const app = [version && `versión ${version}`, plataforma].filter(Boolean).join(', ');
  const lineas = [
    'Alguien reportó una respuesta de la IA desde la app.',
    '',
    `Función: ${ORIGENES[origen]}`,
    `Motivo: ${MOTIVOS[motivo]}`,
    `Comentario: ${comentario ?? '(sin comentario)'}`,
    `App: ${app || '(no la mandó)'}`,
    `IA: ${iaNombre ?? '(apagada)'}`,
    `Fecha: ${fechaArgentina(fecha)} (Argentina)`,
  ];
  if (pregunta) lineas.push('', '--- Mensaje de la persona ---', pregunta);
  lineas.push('', '--- Respuesta de la IA ---', respuesta);
  return { asunto: `Reporte de IA: ${ORIGENES[origen]} · ${MOTIVOS[motivo]}`, texto: lineas.join('\n') };
}

// mailer: el de las cuentas (cuentas/mail.js). topeDia: MAIL_TOPE_DIA, el de los códigos.
function crearReportes(pool, { mailer, topeDia, para = PARA_POR_DEFECTO, iaNombre = null, tope = TOPE_REPORTES_DIA }) {
  return {
    // 'ok' o 'sinCupo' (se llegó al tope de reportes o de mails del día). Tira si el mail falla.
    async enviar(reporte) {
      const { rows } = await pool.query(
        `SELECT count(*) FILTER (WHERE email_hmac = $1)::int AS reportes, count(*)::int AS total
         FROM envios_email WHERE enviado > now() - interval '1 day'`,
        [MARCA_ENVIO],
      );
      if (rows[0].reportes >= tope || rows[0].total >= topeDia) return 'sinCupo';
      await pool.query('INSERT INTO envios_email (email_hmac) VALUES ($1)', [MARCA_ENVIO]);
      const { asunto, texto } = mailReporte(reporte, { iaNombre });
      await mailer.enviar({ para, asunto, texto });
      return 'ok';
    },
  };
}

// reportes: crearReportes(...), o null si no hay con qué mandar mails (responde 503).
function crearRutasReportes({ reportes, uso, limites }) {
  const router = express.Router();

  router.post(
    '/reportes',
    crearLimitador(limites.reportes),
    exigirDispositivo,
    express.json({ limit: '40kb' }),
    async (req, res) => {
      if (!reportes) return res.status(503).json({ error: MENSAJES_REPORTES.noSalio });
      const pedido = esquemaReporte.safeParse(req.body);
      if (!pedido.success) return res.status(400).json({ error: MENSAJES_REPORTES.invalido });

      const { permitido } = await uso.consumir(req.usuario, 'reportes', LIMITE_REPORTES_DIA);
      if (!permitido) return res.status(429).json(respuestaLimiteDiario('reportes', LIMITE_REPORTES_DIA));
      const devolver = () => uso.devolver(req.usuario, 'reportes').catch(() => {});
      try {
        if ((await reportes.enviar(pedido.data)) === 'sinCupo') {
          await devolver();
          return res.status(503).json({ error: MENSAJES_REPORTES.noSalio });
        }
      } catch (error) {
        await devolver();
        console.error(`Reporte de IA: ${error.message}`);
        return res.status(502).json({ error: MENSAJES_REPORTES.noSalio });
      }
      res.status(204).end();
    },
  );

  router.use((error, req, res, next) => {
    if (req.path !== '/reportes') return next(error);
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'El reporte es demasiado grande' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'El cuerpo no es JSON válido' });
    next(error);
  });

  return router;
}

module.exports = {
  LIMITE_REPORTES_DIA,
  TOPE_REPORTES_DIA,
  PARA_POR_DEFECTO,
  MARCA_ENVIO,
  ORIGENES,
  MOTIVOS,
  LARGOS,
  MENSAJES_REPORTES,
  mailReporte,
  crearReportes,
  crearRutasReportes,
};
