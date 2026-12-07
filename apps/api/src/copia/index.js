// La copia en la nube en la base: una fila por cuenta y sección, cifrada (cifrado.js). Cada consulta lleva la
// cuenta, que sale siempre de la sesión: con la sesión de una cuenta no se lee ni se pisa la copia de otra.
const { cifrar, descifrar } = require('./cifrado');

// Corre tarea(cliente) en una transacción, con una conexión del pool para ella sola. Si algo falla, ROLLBACK.
async function enTransaccion(pool, tarea) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await tarea(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

// Lo que ocupan los datos ya comprimidos y cifrados. Por sección y por cuenta; secciones, para que no se
// pueda llenar la tabla de filas chiquitas.
const TOPES_COPIA = { seccion: 512 * 1024, cuenta: 2 * 1024 * 1024, secciones: 300 };

// Mismo formato que el CHECK de la tabla (db/migrations/004_copia.sql): perfil, config, comidas:2026-12…
const FORMATO_SECCION = /^[a-z][a-z0-9-]{0,29}(:\d{4}-\d{2})?$/;
const esSeccion = (texto) => typeof texto === 'string' && FORMATO_SECCION.test(texto);

function crearCopia(pool, { clave, claveVersion }, topes = TOPES_COPIA) {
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
    // Todo en una transacción que bloquea la fila de la cuenta (FOR UPDATE): dos subidas a la vez de la misma
    // cuenta, aunque sean de secciones distintas, se hacen una después de la otra, y la segunda ya ve lo que
    // guardó la primera. Así el tope de la cuenta no se pasa nunca.
    async guardar(cuenta, seccion, version, valor) {
      const cifrado = cifrar(clave, { cuenta, seccion }, valor);
      const bytes = cifrado.datos.length;
      if (bytes > topes.seccion) return { resultado: 'grande', tope: 'seccion' };

      return enTransaccion(pool, async (cliente) => {
        const { rows: bloqueada } = await cliente.query('SELECT id FROM cuentas WHERE id = $1 FOR UPDATE', [cuenta]);
        if (bloqueada.length === 0) throw new Error('La cuenta no existe');

        const { rows: secciones } = await cliente.query('SELECT seccion, version, bytes FROM copia_secciones WHERE cuenta = $1', [
          cuenta,
        ]);
        const actual = secciones.find((s) => s.seccion === seccion);
        if ((actual?.version ?? 0) !== version) return { resultado: 'conflicto', version: actual?.version ?? 0 };
        // El tope cuenta lo que quedaría: sin la versión anterior de esta sección.
        const otras = secciones.filter((s) => s.seccion !== seccion);
        const ocupado = otras.reduce((total, s) => total + s.bytes, 0);
        if (ocupado + bytes > topes.cuenta || (!actual && otras.length >= topes.secciones)) {
          return { resultado: 'grande', tope: 'cuenta' };
        }

        const params = [cuenta, seccion, cifrado.datos, cifrado.iv, claveVersion, bytes];
        const { rows } = actual
          ? await cliente.query(
              `UPDATE copia_secciones
               SET version = version + 1, datos = $3, iv = $4, clave_version = $5, bytes = $6, actualizada = now()
               WHERE cuenta = $1 AND seccion = $2
               RETURNING version, actualizada`,
              params,
            )
          : await cliente.query(
              `INSERT INTO copia_secciones (cuenta, seccion, version, datos, iv, clave_version, bytes)
               VALUES ($1, $2, 1, $3, $4, $5, $6)
               RETURNING version, actualizada`,
              params,
            );
        return { resultado: 'ok', version: rows[0].version, actualizada: rows[0].actualizada };
      });
    },

    // Borra una sección (la app borra los meses que ya descartó por viejos). true si estaba.
    async borrar(cuenta, seccion) {
      const { rowCount } = await pool.query('DELETE FROM copia_secciones WHERE cuenta = $1 AND seccion = $2', [cuenta, seccion]);
      return rowCount > 0;
    },
  };
}

module.exports = { TOPES_COPIA, crearCopia, esSeccion };
