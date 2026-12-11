// La app de Express, sin escuchar en un puerto: así los tests la usan directo.
const express = require('express');
const helmet = require('helmet');
const { LIMITES, SALTOS_PROXY, crearLimitador } = require('./limites');
const { crearUsoDiario } = require('./uso');
const { crearRutasIa } = require('./rutasIa');
const { crearRutasUsuario } = require('./rutasUsuario');
const { crearRutasCuentas } = require('./rutasCuentas');
const { crearRutasCopia } = require('./rutasCopia');
const { crearRutasReportes } = require('./reportes');
const { crearRutasPremium, crearExigirPremium } = require('./premium');
const { LIMITES_DIARIOS_POR_DEFECTO, TOPE_DIA_POR_DEFECTO } = require('./ia/config');

// limites: para que los tests usen otros números; por defecto, los de limites.js.
// ia: el proveedor de IA (ia/index.js), o null si está apagada.
// uso: el uso diario de la IA (uso.js); por defecto, en la base.
// topeIaDia: pedidos de IA por día entre todos los dispositivos (IA_TOPE_DIA).
// auth: las cuentas ({ codigos, mailer, sesiones, cuentas }, ver cuentas/), o null si están apagadas.
// copia: la copia en la nube (ver copia/), o null si está apagada.
// reportes: los reportes de respuestas de la IA (reportes.js), o null si no hay con qué mandar mails.
// premium: el Premium verificado (premium.js) y configPremium, si se exige y el webhook (leerConfigPremium).
// Sin ellos (los tests de otras rutas), no se exige Premium.
function crearApp({
  pool,
  limites = {},
  ia = null,
  uso = crearUsoDiario(pool),
  limitesDiarios = LIMITES_DIARIOS_POR_DEFECTO,
  topeIaDia = TOPE_DIA_POR_DEFECTO,
  auth = null,
  copia = null,
  reportes = null,
  premium = null,
  configPremium = { exigido: false, webhook: null },
}) {
  const todosLosLimites = { ...LIMITES, ...limites };
  if (configPremium.exigido && !premium) throw new Error('Se exige Premium pero no hay con qué verificarlo');
  const exigirPremium = crearExigirPremium({ premium, config: configPremium, sesiones: auth?.sesiones ?? null });
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', SALTOS_PROXY);
  app.use(helmet());

  // Uptime: no toca la base (Neon se suspende entre sondas). Sin límite de pedidos.
  app.get('/vivo', (_req, res) => res.json({ ok: true }));

  // De acá para abajo, todo con el límite general.
  app.use(crearLimitador(todosLosLimites.general));

  // Las rutas de IA leen su propio cuerpo (la foto pesa más que el límite general).
  app.use(crearRutasIa({ ia, uso, limitesDiarios, topeIaDia, exigirPremium, limites: todosLosLimites }));
  // El webhook de RevenueCat: lee su propio cuerpo, como las de IA.
  if (premium) app.use(crearRutasPremium({ premium, config: configPremium }));
  app.use(crearRutasUsuario({ uso }));
  // La copia también: una sección puede pesar más de 10 kb.
  app.use(crearRutasCopia({ auth, copia, limites: todosLosLimites }));
  // Y el reporte: la respuesta del coach que se reporta puede pasar de 10 kb.
  app.use(crearRutasReportes({ reportes, uso, limites: todosLosLimites }));

  app.use(express.json({ limit: '10kb' }));

  app.use(crearRutasCuentas({ auth, limites: todosLosLimites }));

  // Health del deploy: si la API no ve la base, el deploy falla
  app.get('/salud', crearLimitador(todosLosLimites.salud), async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, base: true });
    } catch {
      res.status(503).json({ ok: false, base: false });
    }
  });

  app.use((_req, res) => res.status(404).json({ error: 'No encontrado' }));

  // Cualquier otro error, siempre en JSON y sin detalles internos.
  app.use((error, _req, res, _next) => {
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? 'Error interno' : 'Pedido inválido' });
  });
  return app;
}

module.exports = { crearApp };
