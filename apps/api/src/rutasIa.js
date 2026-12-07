// Rutas de IA: la foto del plato y el coach. La app nunca llama a la IA directo: siempre por acá.
// Cada ruta tiene, en orden: límite por IP, ID de dispositivo, IA disponible, cuerpo, límite diario.
const express = require('express');
const { z } = require('zod');
const { crearLimitador } = require('./limites');
const { exigirDispositivo, respuestaLimiteDiario } = require('./uso');
const { COMIDAS, leerResultadoFoto } = require('./ia/foto');
const { ErrorImagen, prepararJpeg, tipoImagen } = require('./imagen');
const { esquemaPedidoCoach, esquemaPedidoConsejo, erroresPedido, mensajesParaIa } = require('./ia/coach');
const { leerConsejo } = require('./ia/consejo');
const { leerRespuestaCoach } = require('./ia/acciones');
const { ErrorIa } = require('./ia/proveedor');

const MAXIMO_FOTO = '2mb';
// El contexto del coach trae el perfil, el resumen de la semana y las rutinas (el catálogo lo pone la API).
const MAXIMO_COACH = '100kb';
const esquemaComida = z.enum(COMIDAS).optional();
// Comida por voz: lo que dictó el usuario, de 1 a 500 caracteres.
const LARGO_TEXTO = { minimo: 1, maximo: 500 };
const esquemaPedidoTexto = z.object({
  texto: z.string().trim().min(LARGO_TEXTO.minimo).max(LARGO_TEXTO.maximo),
  comida: z.enum(COMIDAS).nullish(),
});
const MENSAJE_NO_JPEG_NI_PNG = 'Mandá la foto como JPEG o PNG (Content-Type: image/jpeg o image/png)';

const MENSAJES_ERROR = {
  foto: 'No pudimos analizar la foto, probá de nuevo en un momento',
  texto: 'No pudimos entender lo que comiste, probá de nuevo en un momento',
  rechazoTexto: 'No pudimos entender lo que comiste. Probá decirlo de otra forma',
  rechazoFoto: 'No pudimos analizar esta foto. Probá con otra',
  coach: 'El coach no pudo responder, probá de nuevo en un momento',
  rechazoCoach: 'El coach no puede responder eso. Probá preguntarlo de otra forma',
  consejo: 'No pudimos armar el consejo de hoy, probá de nuevo en un momento',
};

function crearRutasIa({ ia, uso, limitesDiarios, limites }) {
  const router = express.Router();
  const limitadorIa = crearLimitador(limites.ia);

  function iaDisponible(_req, res, next) {
    if (!ia) return res.status(503).json({ error: 'La IA no está disponible en este momento' });
    next();
  }

  // Suma un uso del día y corre `pedido`. Si la IA falla, el uso se devuelve.
  async function conUsoDiario(req, res, tipo, pedido, mensajeError) {
    const limite = limitesDiarios[tipo];
    const { permitido } = await uso.consumir(req.usuario, tipo, limite);
    if (!permitido) return res.status(429).json(respuestaLimiteDiario(tipo, limite));
    try {
      res.json(await pedido());
    } catch (error) {
      await uso.devolver(req.usuario, tipo).catch(() => {});
      console.error(`IA (${ia.nombre}, ${tipo}): ${error.message}`);
      const rechazo = error instanceof ErrorIa && error.tipo === 'rechazo';
      res.status(rechazo ? 422 : 502).json({ error: rechazo ? mensajeError.rechazo : mensajeError.otro });
    }
  }

  router.post(
    '/comida/foto',
    limitadorIa,
    exigirDispositivo,
    iaDisponible,
    express.raw({ type: ['image/jpeg', 'image/png'], limit: MAXIMO_FOTO }),
    async (req, res) => {
      // Solo express.raw (image/jpeg o image/png) deja un Buffer. Con otro Content-Type el cuerpo
      // no se lee (undefined); si lo leyó otro parser es un objeto o un array. En los dos casos se corta acá.
      if (req.body === undefined) return res.status(415).json({ error: MENSAJE_NO_JPEG_NI_PNG });
      // typeof y Array.isArray además de Buffer.isBuffer: son las guardas que reconoce CodeQL.
      if (typeof req.body === 'string' || Array.isArray(req.body) || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: 'Cuerpo de foto inválido' });
      }
      // El formato se decide por el contenido, no por el Content-Type.
      const tipo = tipoImagen(req.body);
      if (tipo !== 'jpeg' && tipo !== 'png') return res.status(415).json({ error: MENSAJE_NO_JPEG_NI_PNG });
      const comida = esquemaComida.safeParse(req.query.comida || undefined);
      if (!comida.success) return res.status(400).json({ error: `comida tiene que ser: ${COMIDAS.join(', ')}` });

      // A la IA siempre le llega JPEG: el PNG se convierte acá.
      let foto = req.body;
      if (tipo === 'png') {
        try {
          foto = await prepararJpeg(req.body);
        } catch (error) {
          if (!(error instanceof ErrorImagen)) throw error;
          const grande = error.tipo === 'grande';
          return res
            .status(grande ? 413 : 415)
            .json({ error: grande ? 'La foto tiene demasiados píxeles' : 'No pudimos leer la foto' });
        }
      }

      await conUsoDiario(
        req,
        res,
        'fotos',
        async () => leerResultadoFoto((await ia.analizarFoto(foto, { comida: comida.data ?? null })).datos),
        { rechazo: MENSAJES_ERROR.rechazoFoto, otro: MENSAJES_ERROR.foto },
      );
    },
  );

  // Comida por voz: lo que el usuario dictó con el teclado del celu. Misma respuesta que la foto y el mismo
  // límite diario (cuenta como una foto).
  router.post(
    '/comida/texto',
    limitadorIa,
    exigirDispositivo,
    iaDisponible,
    express.json({ limit: '10kb' }),
    async (req, res) => {
      const pedido = esquemaPedidoTexto.safeParse(req.body);
      if (!pedido.success) {
        return res.status(400).json({ error: `Mandá lo que comiste, de ${LARGO_TEXTO.minimo} a ${LARGO_TEXTO.maximo} caracteres` });
      }
      const { texto, comida } = pedido.data;
      await conUsoDiario(
        req,
        res,
        'fotos',
        async () => leerResultadoFoto((await ia.analizarTexto(texto, { comida: comida ?? null })).datos),
        { rechazo: MENSAJES_ERROR.rechazoTexto, otro: MENSAJES_ERROR.texto },
      );
    },
  );

  router.post(
    '/coach',
    limitadorIa,
    exigirDispositivo,
    iaDisponible,
    express.json({ limit: MAXIMO_COACH }),
    async (req, res) => {
      const pedido = esquemaPedidoCoach.safeParse(req.body);
      if (!pedido.success) {
        return res.status(400).json({ error: 'Pedido inválido', detalles: erroresPedido(pedido.error) });
      }
      const { mensajes, contexto } = pedido.data;

      await conUsoDiario(
        req,
        res,
        'mensajes',
        async () => {
          const { datos } = await ia.responderCoach(mensajesParaIa(mensajes), contexto);
          return leerRespuestaCoach(datos, contexto);
        },
        { rechazo: MENSAJES_ERROR.rechazoCoach, otro: MENSAJES_ERROR.coach },
      );
    },
  );

  // El consejo del día de Inicio: mismo contexto que /coach y los últimos consejos (para rotar el tema).
  // Tiene su propio límite diario: no descuenta de los mensajes del chat.
  router.post(
    '/coach/consejo',
    limitadorIa,
    exigirDispositivo,
    iaDisponible,
    express.json({ limit: MAXIMO_COACH }),
    async (req, res) => {
      const pedido = esquemaPedidoConsejo.safeParse(req.body);
      if (!pedido.success) {
        return res.status(400).json({ error: 'Pedido inválido', detalles: erroresPedido(pedido.error) });
      }
      const { contexto, consejosAnteriores, hora } = pedido.data;

      await conUsoDiario(
        req,
        res,
        'consejos',
        async () => leerConsejo((await ia.darConsejo(contexto, { consejosAnteriores, hora })).datos),
        { rechazo: MENSAJES_ERROR.consejo, otro: MENSAJES_ERROR.consejo },
      );
    },
  );

  // Errores al leer el cuerpo (muy grande o mal formado).
  router.use((error, req, res, next) => {
    if (error.type === 'entity.too.large') {
      const foto = req.path === '/comida/foto';
      return res.status(413).json({ error: foto ? 'La foto pesa más de 2 MB' : 'El pedido es demasiado grande' });
    }
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'El cuerpo no es JSON válido' });
    next(error);
  });

  return router;
}

module.exports = { crearRutasIa };
