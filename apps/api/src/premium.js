// Premium verificado en la API. La app decide qué mostrar con el SDK de RevenueCat, pero eso lo controla el celu:
// las rutas de IA (todas Premium) preguntan acá, con lo que mandó el webhook de RevenueCat.
//
// - Webhook (POST /revenuecat/webhook): RevenueCat manda en Authorization el valor que se configura en su panel
//   (REVENUECAT_WEBHOOK_SECRETO). Cada evento con el entitlement "Premium" actualiza la tabla premium para el
//   cliente y todos sus alias.
// - Rutas de IA (exigirPremium): la app manda X-Compras-Id con su app_user_id de RevenueCat. El anónimo
//   ($RCAnonymousID: y 32 hex) es imposible de adivinar; el de una cuenta es su id, y ese solo vale con la sesión
//   de esa misma cuenta (si no, cualquiera que supiera el id de otra cuenta usaría su Premium).
//
// - Consulta a RevenueCat (REVENUECAT_API_KEY, opcional): si la tabla no conoce el Premium de un cliente (compra
//   de hace segundos, con el webhook todavía en camino, o anterior al webhook), antes del 403 se pregunta a la API
//   REST de RevenueCat. Si lo tiene, se guarda en la tabla; si no (o RevenueCat falla), la respuesta queda en un
//   caché corto en memoria para no preguntar en cada pedido.
//
// IA_SOLO_PREMIUM: "si" (por defecto en producción) o "no" (por defecto en local, y en fitness-dev para los APK
// de prueba, que traen Premium de prueba sin compra).
const crypto = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const { leerToken } = require('./cuentas/sesiones');

const ENTITLEMENT_PREMIUM = 'Premium'; // como en RevenueCat (y en la app, compras.ts): distingue mayúsculas
const LARGO_MINIMO_SECRETO = 32;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ANONIMO = /^\$RCAnonymousID:[0-9a-f]{32}$/;
// Las claves secretas de RevenueCat empiezan con sk_. Con el placeholder de platform, la consulta queda apagada.
const CLAVE_API = /^sk_[A-Za-z0-9_-]{16,}$/;
const URL_API = 'https://api.revenuecat.com/v1/subscribers/';
const ESPERA_API_MS = 3000;
const CACHE_NEGATIVO_MS = 15 * 1000; // "esperá unos segundos y probá de nuevo": que el reintento vuelva a preguntar
const CACHE_MAXIMO = 5000;

// Eventos que dejan Premium hasta expiration_at_ms: los de compra y renovación, y también la cancelación, el
// problema de cobro y la pausa, que no lo cortan hasta que vence (cuando vence llega EXPIRATION).
const DAN_PREMIUM = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
  'CANCELLATION',
  'BILLING_ISSUE',
  'SUBSCRIPTION_PAUSED',
]);

const MENSAJES = {
  sinPremium: 'Esta función es de Premium. Si ya lo compraste, esperá unos segundos y probá de nuevo.',
  sinWebhook: 'El webhook de RevenueCat no está configurado',
};

function leerConfigPremium(env, { esProduccion = false } = {}) {
  const valor = (env.IA_SOLO_PREMIUM || '').trim().toLowerCase();
  if (valor && valor !== 'si' && valor !== 'no') throw new Error('IA_SOLO_PREMIUM tiene que ser "si" o "no"');
  const exigido = valor ? valor === 'si' : esProduccion;
  const secreto = env.REVENUECAT_WEBHOOK_SECRETO || '';
  // Con el placeholder de platform (o uno corto) el webhook queda apagado y, si se exige, nadie tiene Premium.
  const webhook = secreto.length >= LARGO_MINIMO_SECRETO ? { secreto } : null;
  const clave = (env.REVENUECAT_API_KEY || '').trim();
  const api = CLAVE_API.test(clave) ? { clave } : null;
  return {
    exigido,
    webhook,
    motivo: webhook ? null : 'REVENUECAT_WEBHOOK_SECRETO vacío o corto',
    api,
    motivoApi: api ? null : 'REVENUECAT_API_KEY vacía o no es una clave secreta (sk_)',
  };
}

// El cuerpo del webhook: solo lo que se usa. Lo demás que mande RevenueCat se ignora.
const ids = z.array(z.string().min(1).max(200)).max(50).nullish();
const esquemaWebhook = z.object({
  event: z.object({
    type: z.string().max(60),
    app_user_id: z.string().min(1).max(200).nullish(),
    original_app_user_id: z.string().min(1).max(200).nullish(),
    aliases: ids,
    entitlement_ids: ids,
    expiration_at_ms: z.number().int().nonnegative().nullish(),
    event_timestamp_ms: z.number().int().nonnegative(),
    transferred_from: ids,
    transferred_to: ids,
  }),
});

const distintos = (...listas) => [...new Set(listas.flat().filter((x) => typeof x === 'string' && x))];

// Pregunta a la API REST de RevenueCat si un cliente tiene el entitlement Premium ahora. Devuelve
// { activo, vence } (vence null: de por vida) o tira si RevenueCat no responde bien.
function crearConsultaRevenueCat({ clave, fetch = globalThis.fetch, esperaMs = ESPERA_API_MS, ahora = () => Date.now() }) {
  return async function consultar(cliente) {
    const respuesta = await fetch(URL_API + encodeURIComponent(cliente), {
      headers: { Authorization: `Bearer ${clave}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(esperaMs),
    });
    if (!respuesta.ok) throw new Error(`RevenueCat respondió ${respuesta.status}`);
    const cuerpo = await respuesta.json();
    const entitlement = cuerpo?.subscriber?.entitlements?.[ENTITLEMENT_PREMIUM];
    if (!entitlement) return { activo: false, vence: null };
    // El período de gracia (problema de cobro) también es Premium, como en el SDK.
    const fechas = [entitlement.expires_date, entitlement.grace_period_expires_date];
    if (fechas[0] == null) return { activo: true, vence: null };
    const vence = Math.max(...fechas.filter(Boolean).map((f) => Date.parse(f)).filter(Number.isFinite));
    if (!Number.isFinite(vence)) return { activo: false, vence: null };
    return { activo: vence > ahora(), vence: new Date(vence) };
  };
}

// revenuecat: la consulta de arriba (o null). Solo se usa cuando la tabla dice que no.
function crearPremium(pool, { ahora = () => Date.now(), revenuecat = null } = {}) {
  const sinPremiumHasta = new Map(); // cliente -> hasta cuándo no volver a preguntar a RevenueCat

  function recordarSinPremium(cliente) {
    if (sinPremiumHasta.size >= CACHE_MAXIMO) {
      for (const [c, hasta] of sinPremiumHasta) if (hasta <= ahora()) sinPremiumHasta.delete(c);
      if (sinPremiumHasta.size >= CACHE_MAXIMO) sinPremiumHasta.clear();
    }
    sinPremiumHasta.set(cliente, ahora() + CACHE_NEGATIVO_MS);
  }

  // La tabla no lo conoce: pregunta a RevenueCat (salvo que haya dicho que no hace un momento).
  async function preguntarARevenueCat(cliente) {
    if (!revenuecat) return false;
    if ((sinPremiumHasta.get(cliente) ?? 0) > ahora()) return false;
    let estado;
    try {
      estado = await revenuecat(cliente);
    } catch (error) {
      console.error(`No se pudo consultar Premium en RevenueCat: ${error.message}`);
      recordarSinPremium(cliente);
      return false;
    }
    if (!estado.activo) {
      recordarSinPremium(cliente);
      return false;
    }
    sinPremiumHasta.delete(cliente);
    // Con la hora de ahora: un evento del webhook posterior (como EXPIRATION) lo pisa; uno anterior, no.
    await guardar([cliente], { activo: true, vence: estado.vence, eventoMs: ahora() });
    return true;
  }

  // Deja a esos clientes con ese estado si el evento no es más viejo que el último aplicado.
  async function guardar(clientes, { activo, vence, eventoMs }) {
    if (clientes.length === 0) return;
    await pool.query(
      `INSERT INTO premium (cliente, activo, vence, evento_ms)
       SELECT c, $2, $3, $4 FROM unnest($1::text[]) AS c
       ON CONFLICT (cliente) DO UPDATE SET activo = EXCLUDED.activo, vence = EXCLUDED.vence,
         evento_ms = EXCLUDED.evento_ms, actualizado = now()
       WHERE premium.evento_ms <= EXCLUDED.evento_ms`,
      [clientes, activo, vence, eventoMs],
    );
  }

  return {
    // Aplica un evento del webhook (ya validado). Devuelve qué hizo, para los tests y el log.
    async aplicar(evento) {
      const eventoMs = evento.event_timestamp_ms;
      if (evento.type === 'TRANSFER') {
        // Las compras pasan de unos clientes a otros: los nuevos quedan como estaba el mejor de los viejos.
        const desde = distintos(evento.transferred_from ?? []);
        const hacia = distintos(evento.transferred_to ?? []);
        const { rows } = await pool.query(
          `SELECT activo, vence FROM premium WHERE cliente = ANY($1::text[]) AND activo
           ORDER BY vence DESC NULLS FIRST LIMIT 1`,
          [desde],
        );
        if (rows[0]) await guardar(hacia, { activo: true, vence: rows[0].vence, eventoMs });
        await guardar(desde, { activo: false, vence: null, eventoMs });
        return 'transferido';
      }
      if (!(evento.entitlement_ids ?? []).includes(ENTITLEMENT_PREMIUM)) return 'ignorado';
      const clientes = distintos([evento.app_user_id, evento.original_app_user_id], evento.aliases ?? []);
      if (evento.type === 'EXPIRATION') {
        await guardar(clientes, { activo: false, vence: null, eventoMs });
        return 'vencido';
      }
      if (!DAN_PREMIUM.has(evento.type)) return 'ignorado';
      const vence = evento.expiration_at_ms == null ? null : new Date(evento.expiration_at_ms);
      await guardar(clientes, { activo: true, vence, eventoMs });
      return 'premium';
    },

    // Si ese cliente tiene Premium ahora: según la tabla y, si ella dice que no, según RevenueCat.
    async tiene(cliente) {
      const { rows } = await pool.query(
        `SELECT 1 FROM premium WHERE cliente = $1 AND activo AND (vence IS NULL OR vence > $2)`,
        [cliente, new Date(ahora())],
      );
      return rows.length > 0 || preguntarARevenueCat(cliente);
    },

    // Limpieza diaria: lo que dejó de ser Premium hace más de 90 días ya no sirve para nada.
    async limpiar() {
      const { rowCount } = await pool.query(
        `DELETE FROM premium WHERE actualizado < now() - interval '90 days'
           AND (NOT activo OR (vence IS NOT NULL AND vence < now() - interval '90 days'))`,
      );
      return rowCount ?? 0;
    },
  };
}

const igualesEnTiempoConstante = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};

// POST /revenuecat/webhook. 401 sin el secreto, 400 si no es un evento, 200 si se aplicó (o se ignoró a propósito).
function crearRutasPremium({ premium, config }) {
  const router = express.Router();
  router.post('/revenuecat/webhook', express.json({ limit: '64kb' }), async (req, res) => {
    if (!config.webhook) return res.status(503).json({ error: MENSAJES.sinWebhook });
    const recibido = req.get('Authorization') ?? '';
    const esperados = [config.webhook.secreto, `Bearer ${config.webhook.secreto}`];
    if (!esperados.some((e) => igualesEnTiempoConstante(recibido, e))) return res.status(401).json({ error: 'No autorizado' });
    const pedido = esquemaWebhook.safeParse(req.body);
    if (!pedido.success) return res.status(400).json({ error: 'Evento inválido' });
    const resultado = await premium.aplicar(pedido.data.event);
    res.json({ ok: true, resultado });
  });
  router.use((error, req, res, next) => {
    if (req.path !== '/revenuecat/webhook') return next(error);
    if (error.type === 'entity.too.large' || error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Evento inválido' });
    }
    next(error);
  });
  return router;
}

// Middleware para las rutas de IA. Corta con 403 (motivo "premium") si se exige y el cliente no lo tiene.
function crearExigirPremium({ premium, config, sesiones }) {
  return async function exigirPremium(req, res, next) {
    if (!config.exigido) return next();
    const sinPremium = () => res.status(403).json({ error: MENSAJES.sinPremium, motivo: 'premium' });
    const cliente = (req.get('X-Compras-Id') ?? '').trim();
    if (ANONIMO.test(cliente)) return (await premium.tiene(cliente)) ? next() : sinPremium();
    if (UUID.test(cliente) && sesiones) {
      // El id de una cuenta: solo con la sesión de esa cuenta.
      const token = leerToken(req.get('Authorization'));
      const sesion = token ? await sesiones.validar(token) : null;
      if (sesion && sesion.cuenta.toLowerCase() === cliente.toLowerCase() && (await premium.tiene(sesion.cuenta))) {
        return next();
      }
    }
    return sinPremium();
  };
}

module.exports = {
  ENTITLEMENT_PREMIUM,
  MENSAJES_PREMIUM: MENSAJES,
  leerConfigPremium,
  crearPremium,
  crearConsultaRevenueCat,
  crearRutasPremium,
  crearExigirPremium,
};
