// Configuración de las cuentas a partir de las variables de entorno. Función pura: recibe el env.
//
// AUTH_SECRETO     clave para los HMAC de los emails y los códigos (al menos 32 caracteres). En producción
//                  sale de Secret Manager. Sin ella, o si es más corta (por ejemplo el "placeholder" con el que
//                  platform crea el secreto), las cuentas quedan apagadas y sus rutas responden 503: la API
//                  arranca igual y la app sigue funcionando sin cuenta.
// MAIL_PROVEEDOR   resend (con RESEND_API_KEY y MAIL_REMITENTE) o consola (solo desarrollo: el código sale en
//                  la terminal, no se manda ningún mail). Vacío: no se pueden pedir códigos (503).
// MAIL_TOPE_DIA    mails por día entre todos los usuarios (vacío: 90, por debajo de los 100 del plan gratis
//                  de Resend). Al llegar, "No pudimos mandarte el código ahora, probá en un rato".
// GOOGLE_CLIENT_IDS  los OAuth client ID de Google para "Entrar con Google", separados por coma. El primero es
//                  el de tipo "Aplicación web": la app lo pide al ID token (serverClientId) y la API acepta los
//                  tokens para cualquiera de la lista. Vacío o inválido: no se puede entrar con Google (la app
//                  no muestra el botón) y el resto sigue igual.
// REVISION_EMAIL   la cuenta de revisión de las tiendas (Google Play no puede leer nuestro mail): ese email entra
// REVISION_CODIGO  con un código fijo de 6 dígitos, sin que se mande ningún mail. Los dos en Secret Manager,
//                  nunca en el código. Con los mismos límites que cualquier email (5 intentos por código, 3 códigos
//                  cada 15 minutos y 10 por día). Si falta alguno, el email no es válido o el código no tiene 6
//                  dígitos o es fácil de adivinar (000000, 123456...), queda apagada y ese email es uno más.
const { normalizarEmail } = require('./codigos');

const PROVEEDORES_MAIL = ['resend', 'consola'];
const LARGO_MINIMO_SECRETO = 32;
const TOPE_DIA_POR_DEFECTO = 90;

function enteroPositivo(texto, porDefecto, nombre) {
  if (texto === undefined || texto === '') return porDefecto;
  const n = Number(texto);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${nombre} tiene que ser un entero mayor que 0`);
  return n;
}

function leerMail(env, esProduccion) {
  const proveedor = (env.MAIL_PROVEEDOR || '').trim();
  const topeDia = enteroPositivo(env.MAIL_TOPE_DIA, TOPE_DIA_POR_DEFECTO, 'MAIL_TOPE_DIA');
  if (!proveedor) return { proveedor: null, motivo: 'MAIL_PROVEEDOR vacío', topeDia };
  if (!PROVEEDORES_MAIL.includes(proveedor)) {
    throw new Error(`MAIL_PROVEEDOR inválido: ${proveedor} (opciones: ${PROVEEDORES_MAIL.join(', ')})`);
  }
  if (proveedor === 'consola') {
    if (esProduccion) throw new Error('MAIL_PROVEEDOR=consola es solo para desarrollo: en producción se usa resend');
    return { proveedor, topeDia };
  }
  const clave = env.RESEND_API_KEY || '';
  const remitente = (env.MAIL_REMITENTE || '').trim();
  // Los mensajes nombran la variable, nunca su valor.
  if (!clave) {
    if (esProduccion) throw new Error('Falta RESEND_API_KEY: con MAIL_PROVEEDOR=resend en producción es obligatoria');
    return { proveedor: null, motivo: 'falta RESEND_API_KEY', topeDia };
  }
  if (!remitente) throw new Error('Falta MAIL_REMITENTE (por ejemplo: UnaMás <codigo@mail.fixcomap.com>)');
  return { proveedor, clave, remitente, topeDia };
}

// Los client ID de Google: { clientes } o null (con el motivo, para el log), si falta o alguno es inválido.
const FORMATO_CLIENTE_GOOGLE = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
function leerGoogle(env) {
  const clientes = (env.GOOGLE_CLIENT_IDS || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  if (clientes.length === 0) return { clientes: null, motivo: 'GOOGLE_CLIENT_IDS vacío' };
  if (!clientes.every((c) => FORMATO_CLIENTE_GOOGLE.test(c))) {
    return { clientes: null, motivo: 'GOOGLE_CLIENT_IDS tiene un client ID inválido' };
  }
  return { clientes };
}

// Un código fijo fácil de adivinar: todos los dígitos iguales o seguidos para arriba o para abajo.
function codigoTrivial(codigo) {
  const d = [...codigo].map(Number);
  const pasos = new Set(d.slice(1).map((x, i) => (x - d[i] + 10) % 10));
  return pasos.size === 1 && [0, 1, 9].includes([...pasos][0]);
}

// La cuenta de revisión: { email, codigo } o null (con el motivo, para el log; nunca con los valores).
function leerRevision(env) {
  const emailCrudo = (env.REVISION_EMAIL || '').trim();
  const codigo = (env.REVISION_CODIGO || '').trim();
  if (!emailCrudo && !codigo) return { revision: null, motivo: 'sin configurar' };
  const email = normalizarEmail(emailCrudo);
  if (!email) return { revision: null, motivo: 'REVISION_EMAIL vacío o no es un email' };
  if (!/^\d{6}$/.test(codigo)) return { revision: null, motivo: 'REVISION_CODIGO vacío o no tiene 6 dígitos' };
  if (codigoTrivial(codigo)) return { revision: null, motivo: 'REVISION_CODIGO es fácil de adivinar' };
  return { revision: { email, codigo } };
}

// Devuelve { activas: true, secreto, mail, google, revision } o { activas: false, motivo } (index.js lo loguea al
// arrancar). Tira error si la configuración del mail es inválida.
function leerConfigCuentas(env, { esProduccion = false } = {}) {
  const secreto = env.AUTH_SECRETO || '';
  if (!secreto) return { activas: false, motivo: 'falta AUTH_SECRETO' };
  if (secreto.length < LARGO_MINIMO_SECRETO) {
    // El motivo no dice el valor ni su largo.
    return { activas: false, motivo: `AUTH_SECRETO tiene menos de ${LARGO_MINIMO_SECRETO} caracteres` };
  }
  return { activas: true, secreto, mail: leerMail(env, esProduccion), google: leerGoogle(env), revision: leerRevision(env) };
}

module.exports = { PROVEEDORES_MAIL, TOPE_DIA_POR_DEFECTO, leerConfigCuentas, codigoTrivial };
