// Entrar con Google: la app manda el ID token que le dio Google (un JWT firmado por Google) y acá se verifica
// sin librerías, con node:crypto:
// - la firma (RS256) con las claves públicas de Google, que se bajan y se guardan el tiempo que dice Google;
// - que lo emitió Google (iss), que es para nuestra app (aud: uno de GOOGLE_CLIENT_IDS) y que no venció (exp);
// - el usuario es "sub" (el id de Google, no cambia nunca). El email solo se usa si Google lo verificó.
const crypto = require('node:crypto');

const URL_CLAVES = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISORES = new Set(['accounts.google.com', 'https://accounts.google.com']);
// Tolerancia de reloj entre Google y el servidor.
const MARGEN_MS = 60 * 1000;
// Si Google no dice cuánto guardarlas, una hora. Y una clave desconocida no hace bajar las claves más de una
// vez por minuto (un token inventado no puede hacernos pedirlas sin parar).
const GUARDAR_MS = 60 * 60 * 1000;
const ESPERA_CLAVE_NUEVA_MS = 60 * 1000;

class ErrorTokenGoogle extends Error {}

// Las claves públicas de Google por kid, con su caché. fetch y ahora se pueden cambiar en los tests.
function crearClavesGoogle({ fetch = globalThis.fetch, ahora = () => Date.now(), url = URL_CLAVES } = {}) {
  let claves = new Map();
  let vence = 0;
  let bajadas = -Infinity;

  async function bajar() {
    bajadas = ahora();
    const respuesta = await fetch(url);
    if (!respuesta.ok) throw new Error(`Claves de Google: HTTP ${respuesta.status}`);
    const { keys } = await respuesta.json();
    if (!Array.isArray(keys)) throw new Error('Claves de Google: respuesta sin claves');
    const maxAge = /max-age=(\d+)/.exec(respuesta.headers?.get?.('cache-control') ?? '')?.[1];
    claves = new Map(
      keys.filter((k) => typeof k?.kid === 'string').map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]),
    );
    vence = ahora() + (maxAge ? Number(maxAge) * 1000 : GUARDAR_MS);
  }

  return async function clave(kid) {
    const vencidas = ahora() >= vence;
    if (vencidas || (!claves.has(kid) && ahora() - bajadas >= ESPERA_CLAVE_NUEVA_MS)) await bajar();
    return claves.get(kid) ?? null;
  };
}

const parte = (texto) => {
  try {
    return JSON.parse(Buffer.from(texto, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
};

// { sub, email } si el token es válido (email: null si Google no lo verificó); si no, ErrorTokenGoogle.
async function verificarTokenGoogle(token, { clientes, clave, ahora = () => Date.now() }) {
  const partes = typeof token === 'string' ? token.split('.') : [];
  if (partes.length !== 3) throw new ErrorTokenGoogle('no es un JWT');
  const [h, p, firma] = partes;
  const cabecera = parte(h);
  const datos = parte(p);
  if (!cabecera || !datos) throw new ErrorTokenGoogle('JWT ilegible');
  if (cabecera.alg !== 'RS256' || typeof cabecera.kid !== 'string') throw new ErrorTokenGoogle('algoritmo no aceptado');

  const publica = await clave(cabecera.kid);
  if (!publica) throw new ErrorTokenGoogle('clave desconocida');
  const valida = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publica, Buffer.from(firma, 'base64url'));
  if (!valida) throw new ErrorTokenGoogle('firma inválida');

  if (!EMISORES.has(datos.iss)) throw new ErrorTokenGoogle('no lo emitió Google');
  const audiencias = Array.isArray(datos.aud) ? datos.aud : [datos.aud];
  if (!audiencias.some((a) => clientes.includes(a))) throw new ErrorTokenGoogle('es para otra app');
  const t = ahora();
  if (typeof datos.exp !== 'number' || datos.exp * 1000 + MARGEN_MS < t) throw new ErrorTokenGoogle('vencido');
  if (typeof datos.iat === 'number' && datos.iat * 1000 - MARGEN_MS > t) throw new ErrorTokenGoogle('emitido en el futuro');
  if (typeof datos.sub !== 'string' || !datos.sub) throw new ErrorTokenGoogle('sin usuario');

  const email = datos.email_verified === true && typeof datos.email === 'string' ? datos.email.trim().toLowerCase() : null;
  return { sub: datos.sub, email };
}

module.exports = { ErrorTokenGoogle, URL_CLAVES, crearClavesGoogle, verificarTokenGoogle };
