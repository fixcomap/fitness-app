// Límites de pedidos por IP. Cada grupo de rutas tiene el suyo: para sumar uno nuevo
// se agrega acá y se usa con crearLimitador().
// El conteo es en memoria, por instancia de Cloud Run. Los límites por usuario y por día
// de la IA están aparte, en la base (uso.js).
const { rateLimit } = require('express-rate-limit');

const MINUTO_MS = 60 * 1000;

const LIMITES = {
  // Todas las rutas salvo /vivo
  general: { ventanaMs: MINUTO_MS, maximo: 120 },
  // /salud consulta la base
  salud: { ventanaMs: MINUTO_MS, maximo: 30 },
  // Rutas de IA (foto y coach, compartido): cada pedido cuesta plata
  ia: { ventanaMs: MINUTO_MS, maximo: 10 },
  // /auth: pedir códigos y entrar (además de los límites por email y por IP de los códigos, que se cuentan en la base)
  auth: { ventanaMs: MINUTO_MS, maximo: 10 },
  // /copia: la primera copia de una cuenta sube una sección por pedido (perfil, rutinas, cada mes del diario…)
  copia: { ventanaMs: MINUTO_MS, maximo: 60 },
  // /reportes: cada reporte es un mail, del mismo cupo diario de Resend que los códigos
  reportes: { ventanaMs: MINUTO_MS, maximo: 5 },
};

const MENSAJE_LIMITE = { error: 'Demasiados pedidos, probá en un momento' };

// Cloud Run pone un balanceador adelante: se confía sólo en ese salto, así req.ip es la IP
// del cliente (la última de X-Forwarded-For) y no se puede falsear agregando IPs antes.
const SALTOS_PROXY = 1;

function crearLimitador({ ventanaMs, maximo }) {
  return rateLimit({
    windowMs: ventanaMs,
    limit: maximo,
    // RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset y RateLimit-Policy
    standardHeaders: 'draft-6',
    legacyHeaders: false,
    handler: (_req, res, _next, opciones) => res.status(opciones.statusCode).json(MENSAJE_LIMITE),
  });
}

module.exports = { LIMITES, MENSAJE_LIMITE, SALTOS_PROXY, crearLimitador };
