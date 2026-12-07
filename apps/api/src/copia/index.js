// La copia en la nube en la base: una fila por cuenta y sección, cifrada (cifrado.js). Cada consulta lleva la
// cuenta, que sale siempre de la sesión: con la sesión de una cuenta no se lee ni se pisa la copia de otra.
const { cifrar, descifrar } = require('./cifrado');

// Lo que ocupan los datos ya comprimidos y cifrados. Por sección y por cuenta; secciones, para que no se
// pueda llenar la tabla de filas chiquitas.
const TOPES_COPIA = { seccion: 512 * 1024, cuenta: 2 * 1024 * 1024, secciones: 300 };

// Mismo formato que el CHECK de la tabla (db/migrations/004_copia.sql): perfil, config, comidas:2026-12…
const FORMATO_SECCION = /^[a-z][a-z0-9-]{0,29}(:\d{4}-\d{2})?$/;
const esSeccion = (texto) => typeof texto === 'string' && FORMATO_SECCION.test(texto);

function crearCopia(pool, { clave, claveVersion }, topes = TOPES_COPIA) {
  async function versionActual(cuenta, seccion) {
    const { rows } = await pool.query('SELECT version FROM copia_secciones WHERE cuenta = $1 AND seccion = $2', [cuenta, seccion]);
    return rows[0]?.version ?? 0;
  }

  return {
    // Las secciones de la cuenta, sin los datos: lo que la app compara con sus versiones.
    async listar(cuenta) {
      const { rows } = await pool.query(
        `SELECT seccion, version, bytes, actualizada FROM copia_secciones WHERE cuenta = $1 ORDER BY seccion`,
        [cuenta],
      );
      return rows;
    },

    // { seccion, version, actualizada, datos } o null si esa sección no está.
    async leer(cuenta, seccion) {
      const { rows } = await pool.query(
        `SELECT version, actualizada, datos, iv, clave_version FROM copia_secciones WHERE cuenta = $1 AND seccion = $2`,
        [cuenta, seccion],
      );
      const fila = rows[0];
      if (!fila) return null;
      if (fila.clave_version !== claveVersion) throw new Error(`Copia cifrada con otra clave (${fila.clave_version})`);
      const datos = descifrar(clave, { cuenta, seccion }, { datos: Buffer.from(fila.datos), iv: Buffer.from(fila.iv) });
      return { seccion, version: fila.version, actualizada: fila.actualizada, datos };
    },

    // Guarda la sección si version es la que hay ahora (0: todavía no existe). Devuelve
    //   { resultado: 'ok', version, actualizada }  con la versión nueva;
    //   { resultado: 'conflicto', version }        si otro celu subió antes: version es la que hay ahora;
    //   { resultado: 'grande', tope }              si pasa el tope de la sección o el de la cuenta.
    async guardar(cuenta, seccion, version, valor) {
      const cifrado = cifrar(clave, { cuenta, seccion }, valor);
      const bytes = cifrado.datos.length;
      if (bytes > topes.seccion) return { resultado: 'grande', tope: 'seccion' };

      // Una sola consulta: la versión y el tope de la cuenta se chequean en el mismo momento en que se guarda.
      // (Dos secciones distintas guardadas a la vez pueden pasar el tope por poco: es un tope de cuidado.)
      const params = [cuenta, seccion, cifrado.datos, cifrado.iv, claveVersion, bytes, topes.cuenta];
      const { rows } =
        version === 0
          ? await pool.query(
              `INSERT INTO copia_secciones (cuenta, seccion, version, datos, iv, clave_version, bytes)
               SELECT $1, $2, 1, $3, $4, $5, $6
               WHERE (SELECT coalesce(sum(bytes), 0) FROM copia_secciones WHERE cuenta = $1) + $6::int <= $7::int
                 AND (SELECT count(*) FROM copia_secciones WHERE cuenta = $1) < $8::int
               ON CONFLICT (cuenta, seccion) DO NOTHING
               RETURNING version, actualizada`,
              [...params, topes.secciones],
            )
          : await pool.query(
              `UPDATE copia_secciones
               SET version = version + 1, datos = $3, iv = $4, clave_version = $5, bytes = $6, actualizada = now()
               WHERE cuenta = $1 AND seccion = $2 AND version = $8::int
                 AND (SELECT coalesce(sum(bytes), 0) FROM copia_secciones WHERE cuenta = $1 AND seccion <> $2) + $6::int <= $7::int
               RETURNING version, actualizada`,
              [...params, version],
            );
      if (rows[0]) return { resultado: 'ok', version: rows[0].version, actualizada: rows[0].actualizada };

      // No se guardó: o la versión no era la de ahora, o no entraba en la cuenta.
      const actual = await versionActual(cuenta, seccion);
      if (actual !== version) return { resultado: 'conflicto', version: actual };
      return { resultado: 'grande', tope: 'cuenta' };
    },
  };
}

module.exports = { TOPES_COPIA, crearCopia, esSeccion };
