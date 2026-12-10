// Sesiones de las cuentas, con un token opaco (no es un JWT): 32 bytes al azar que la app guarda en SecureStore
// y manda en cada pedido como "Authorization: Bearer <token>". En la base va solo su SHA-256, así que con una
// copia de la base no se puede entrar a ninguna cuenta, y cerrar una sesión corta el acceso en el momento.
//
// Duración: vence a los DIAS_SIN_USO días sin usarla. Cada uso la estira (como mucho una escritura por día) y
// nunca pasa de TOPE_DIAS desde que se abrió: ahí hay que volver a entrar.
const crypto = require('node:crypto');

const DIAS_SIN_USO = 90;
const TOPE_DIAS = 365;
const BYTES_TOKEN = 32;
// 32 bytes en base64url: 43 caracteres.
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const generarToken = () => crypto.randomBytes(BYTES_TOKEN).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token, 'utf8').digest();

// El token de "Authorization: Bearer <token>", o null si no hay uno con el formato correcto.
function leerToken(header) {
  if (typeof header !== 'string') return null;
  const [tipo, token, ...resto] = header.trim().split(/\s+/);
  if (resto.length > 0 || !tipo || tipo.toLowerCase() !== 'bearer') return null;
  return FORMATO_TOKEN.test(token ?? '') ? token : null;
}

// El nombre del celu que manda la app ("iPhone de Ana"), recortado; null si no vino.
function limpiarNombreCelu(nombre) {
  if (typeof nombre !== 'string') return null;
  const limpio = nombre.replace(/[\p{C}]/gu, '').trim().slice(0, 60);
  return limpio || null;
}

function crearSesiones(pool, { diasSinUso = DIAS_SIN_USO, topeDias = TOPE_DIAS } = {}) {
  return {
    // Abre una sesión para la cuenta. El token se devuelve una sola vez: después solo queda su hash.
    async abrir(cuenta, nombreCelu = null) {
      const token = generarToken();
      const { rows } = await pool.query(
        `INSERT INTO sesiones (id, cuenta, token_hash, vence, vence_max, nombre_celu)
         VALUES (gen_random_uuid(), $1, $2, now() + make_interval(days => $3::integer),
                 now() + make_interval(days => $4::integer), $5)
         RETURNING id, vence`,
        [cuenta, hashToken(token), diasSinUso, topeDias, limpiarNombreCelu(nombreCelu)],
      );
      return { token, id: rows[0].id, vence: rows[0].vence };
    },

    // La sesión de ese token si sigue vigente ({ id, cuenta }), o null. Si no se usó en el último día, la estira.
    async validar(token) {
      const hash = hashToken(token);
      const { rows } = await pool.query(
        `SELECT id, cuenta, usada < now() - interval '1 day' AS estirar
         FROM sesiones WHERE token_hash = $1 AND vence > now() AND vence_max > now()`,
        [hash],
      );
      if (rows.length === 0) return null;
      const { id, cuenta, estirar } = rows[0];
      if (estirar) {
        await pool.query(
          `UPDATE sesiones SET usada = now(), vence = least(now() + make_interval(days => $2::integer), vence_max)
           WHERE id = $1`,
          [id, diasSinUso],
        );
      }
      return { id, cuenta };
    },

    // Cierra una sesión. La cuenta va siempre en el WHERE: nadie cierra la sesión de otro.
    async cerrar(cuenta, id) {
      await pool.query('DELETE FROM sesiones WHERE id = $1 AND cuenta = $2', [id, cuenta]);
    },

    // Cierra todas las sesiones de la cuenta (en todos los celus).
    async cerrarTodas(cuenta) {
      const { rowCount } = await pool.query('DELETE FROM sesiones WHERE cuenta = $1', [cuenta]);
      return rowCount ?? 0;
    },
  };
}

const NO_AUTORIZADO = { error: 'Tu sesión venció o no es válida. Volvé a entrar.' };

// Middleware: deja la cuenta en req.cuenta y la sesión en req.sesion, o corta con 401. Las rutas de cuenta
// sacan la cuenta solo de acá, nunca del cuerpo ni de la URL.
function exigirSesion(sesiones) {
  return async (req, res, next) => {
    const token = leerToken(req.get('Authorization'));
    if (!token) return res.status(401).json(NO_AUTORIZADO);
    const sesion = await sesiones.validar(token);
    if (!sesion) return res.status(401).json(NO_AUTORIZADO);
    req.cuenta = sesion.cuenta;
    req.sesion = sesion.id;
    next();
  };
}

module.exports = {
  DIAS_SIN_USO,
  TOPE_DIAS,
  NO_AUTORIZADO,
  generarToken,
  hashToken,
  leerToken,
  limpiarNombreCelu,
  crearSesiones,
  exigirSesion,
};
