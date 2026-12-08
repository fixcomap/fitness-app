// Rutas de la copia en la nube: todas con sesión (exigirSesion), y la cuenta sale solo de ella, nunca del pedido.
//   GET /copia             las secciones con su versión, sin los datos
//   GET /copia/:seccion    los datos de una sección
//   PUT /copia/:seccion    { version, datos }: guarda si version es la que hay (0 si es nueva); si no, 409
//   DELETE /copia/:seccion la borra (la app borra los meses que el celu ya descartó por viejos): 204, estuviera o no
// auth: las cuentas (ver cuentas/) y copia: el almacén (ver copia/), o null si están apagadas (503).
// Leen su propio cuerpo, más grande que el límite general de 10 kb: van antes de express.json en app.js.
const express = require('express');
const { crearLimitador } = require('./limites');
const { exigirSesion } = require('./cuentas/sesiones');
const { MENSAJES_CUENTAS } = require('./rutasCuentas');
const { TOPES_COPIA, esSeccion } = require('./copia');

// Lo que puede pesar el JSON de una sección antes de comprimir. El tope que importa es el de lo guardado
// (TOPES_COPIA.seccion, ya comprimido): este solo frena cuerpos absurdos antes de leerlos.
const LIMITE_CUERPO = '4mb';

const MENSAJES = {
  apagada: 'La copia en la nube no está disponible en este momento. Tus datos siguen en este celu.',
  seccionInvalida: 'Esa sección de la copia no existe.',
  noEsta: 'Esa sección todavía no está en la copia.',
  pedidoInvalido: 'Hace falta la versión de la que partís y los datos.',
  conflicto: 'Otro celu cambió esta sección. Bajala, juntala con la tuya y volvé a subirla.',
  grande: 'La copia es demasiado grande.',
};

const esVersion = (v) => Number.isInteger(v) && v >= 0 && v <= 2 ** 31 - 1;

function crearRutasCopia({ auth, copia, limites }) {
  const router = express.Router();

  router.use('/copia', crearLimitador(limites.copia), (req, res, next) => {
    if (!auth) return res.status(503).json({ error: MENSAJES_CUENTAS.apagadas });
    if (!copia) return res.status(503).json({ error: MENSAJES.apagada, motivo: 'copia' });
    exigirSesion(auth.sesiones)(req, res, next);
  });

  const seccionValida = (req, res, next) => {
    if (!esSeccion(req.params.seccion)) return res.status(400).json({ error: MENSAJES.seccionInvalida });
    next();
  };

  router.get('/copia', async (req, res) => {
    const secciones = await copia.listar(req.cuenta);
    const bytes = secciones.reduce((total, s) => total + s.bytes, 0);
    res.json({ secciones, bytes, topes: { seccion: TOPES_COPIA.seccion, cuenta: TOPES_COPIA.cuenta } });
  });

  router.get('/copia/:seccion', seccionValida, async (req, res) => {
    const seccion = await copia.leer(req.cuenta, req.params.seccion);
    if (!seccion) return res.status(404).json({ error: MENSAJES.noEsta });
    res.json(seccion);
  });

  router.put('/copia/:seccion', seccionValida, express.json({ limit: LIMITE_CUERPO }), async (req, res) => {
    const { version, datos } = req.body ?? {};
    if (!esVersion(version) || datos === undefined || datos === null) {
      return res.status(400).json({ error: MENSAJES.pedidoInvalido });
    }
    const guardado = await copia.guardar(req.cuenta, req.params.seccion, version, datos);
    if (guardado.resultado === 'conflicto') {
      return res.status(409).json({ error: MENSAJES.conflicto, motivo: 'version', version: guardado.version });
    }
    if (guardado.resultado === 'grande') {
      return res.status(413).json({ error: MENSAJES.grande, motivo: guardado.tope });
    }
    res.json({ version: guardado.version, actualizada: guardado.actualizada });
  });

  router.delete('/copia/:seccion', seccionValida, async (req, res) => {
    await copia.borrar(req.cuenta, req.params.seccion);
    res.status(204).end();
  });

  return router;
}

module.exports = { MENSAJES_COPIA: MENSAJES, crearRutasCopia };
