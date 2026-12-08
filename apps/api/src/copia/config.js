// Configuración de la copia en la nube a partir de las variables de entorno. Función pura: recibe el env.
//
// COPIAS_CLAVE  la clave de AES-256-GCM con que se cifra la copia: 32 bytes al azar en base64 (se genera con
//               `openssl rand -base64 32`). En producción sale de Secret Manager. Si falta o no son 32 bytes
//               (por ejemplo el "placeholder" con que platform crea el secreto), la copia queda apagada y sus
//               rutas responden 503: la API arranca igual, y las cuentas y la app siguen funcionando.

const LARGO_CLAVE = 32;
// Base64 estándar o URL, con o sin relleno.
const FORMATO_BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
// La versión de la clave actual: se guarda en cada sección para poder rotarla más adelante.
const CLAVE_VERSION = 1;

// Devuelve { activa: true, clave: Buffer, claveVersion } o { activa: false, motivo } (index.js lo loguea al
// arrancar). Los motivos no dicen el valor ni su largo.
function leerConfigCopia(env) {
  const texto = (env.COPIAS_CLAVE || '').trim();
  if (!texto) return { activa: false, motivo: 'falta COPIAS_CLAVE' };
  const clave = FORMATO_BASE64.test(texto) ? Buffer.from(texto, 'base64') : null;
  if (!clave || clave.length !== LARGO_CLAVE) {
    return { activa: false, motivo: `COPIAS_CLAVE tiene que ser de ${LARGO_CLAVE} bytes en base64` };
  }
  return { activa: true, clave, claveVersion: CLAVE_VERSION };
}

module.exports = { CLAVE_VERSION, leerConfigCopia };
