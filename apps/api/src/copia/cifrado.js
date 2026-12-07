// Cifrado de cada sección de la copia: gzip y después AES-256-GCM con la clave del servidor (COPIAS_CLAVE).
// Cada vez con un IV de 12 bytes al azar, y con la cuenta y la sección como dato asociado: una fila copiada a
// otra cuenta o a otra sección no se puede descifrar, y cualquier cambio en los bytes hace fallar el descifrado.
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const ALGORITMO = 'aes-256-gcm';
const LARGO_IV = 12;
const LARGO_ETIQUETA = 16;

const datoAsociado = (cuenta, seccion) => Buffer.from(`${cuenta}\n${seccion}`, 'utf8');

// datos: cualquier valor JSON. Devuelve { datos: texto cifrado + etiqueta, iv }.
function cifrar(clave, { cuenta, seccion }, valor) {
  const comprimido = zlib.gzipSync(Buffer.from(JSON.stringify(valor), 'utf8'));
  const iv = crypto.randomBytes(LARGO_IV);
  const cifrador = crypto.createCipheriv(ALGORITMO, clave, iv, { authTagLength: LARGO_ETIQUETA });
  cifrador.setAAD(datoAsociado(cuenta, seccion));
  const cifrado = Buffer.concat([cifrador.update(comprimido), cifrador.final(), cifrador.getAuthTag()]);
  return { datos: cifrado, iv };
}

// Lo inverso de cifrar. Tira error si la clave, la cuenta, la sección o los bytes no son los mismos.
function descifrar(clave, { cuenta, seccion }, { datos, iv }) {
  if (datos.length < LARGO_ETIQUETA) throw new Error('Copia ilegible');
  const descifrador = crypto.createDecipheriv(ALGORITMO, clave, iv, { authTagLength: LARGO_ETIQUETA });
  descifrador.setAAD(datoAsociado(cuenta, seccion));
  descifrador.setAuthTag(datos.subarray(datos.length - LARGO_ETIQUETA));
  const comprimido = Buffer.concat([descifrador.update(datos.subarray(0, datos.length - LARGO_ETIQUETA)), descifrador.final()]);
  return JSON.parse(zlib.gunzipSync(comprimido).toString('utf8'));
}

module.exports = { cifrar, descifrar };
