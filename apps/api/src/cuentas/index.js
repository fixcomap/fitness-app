// Arma las cuentas a partir de su configuración (config.js), o null si están apagadas.
const { crearCodigos } = require('./codigos');
const { crearCuentas } = require('./cuentas');
const { crearClavesGoogle, verificarTokenGoogle } = require('./google');
const { crearMailer } = require('./mail');
const { crearSesiones } = require('./sesiones');

function crearAuth(pool, config, opciones = {}) {
  if (!config.activas) return null;
  // La cuenta de revisión de las tiendas: null si REVISION_EMAIL y REVISION_CODIGO no están bien configurados.
  const revision = config.revision?.revision ?? null;
  return {
    codigos: crearCodigos(pool, { secreto: config.secreto, topeDia: config.mail.topeDia, revision }),
    mailer: crearMailer(config.mail, opciones),
    sesiones: crearSesiones(pool),
    cuentas: crearCuentas(pool, { emailRevision: revision?.email ?? null }),
    // Entrar con Google: null si GOOGLE_CLIENT_IDS no está configurado.
    google: crearGoogle(config.google, opciones),
  };
}

function crearGoogle(config, { clavesGoogle } = {}) {
  const clientes = config?.clientes;
  if (!clientes) return null;
  const clave = clavesGoogle ?? crearClavesGoogle();
  return {
    clienteWeb: clientes[0],
    verificar: (token) => verificarTokenGoogle(token, { clientes, clave }),
  };
}

// Lo vencido de las cuentas: sesiones, códigos y los envíos de más de un día (los límites miran 24 horas).
// Corre con la limpieza diaria (limpieza.js).
function crearLimpiezaCuentas(pool) {
  return async function limpiarCuentas() {
    const sesiones = await pool.query('DELETE FROM sesiones WHERE vence < now() OR vence_max < now()');
    const codigos = await pool.query('DELETE FROM codigos_email WHERE vence < now()');
    const envios = await pool.query(`DELETE FROM envios_email WHERE enviado < now() - interval '1 day'`);
    return { sesiones: sesiones.rowCount ?? 0, codigos: codigos.rowCount ?? 0, envios: envios.rowCount ?? 0 };
  };
}

module.exports = { crearAuth, crearLimpiezaCuentas };
