// Conservación: el uso diario se guarda 90 días. Esto borra lo más viejo y los usuarios que quedaron sin uso
// (los que no usaron el coach ni la foto en 90 días). Corre al arrancar la API y después una vez por día.
const { HOY } = require('./uso');

const DIAS_CONSERVACION = 90;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

function crearLimpieza(pool, { dias = DIAS_CONSERVACION } = {}) {
  return async function limpiar() {
    const uso = await pool.query(`DELETE FROM uso_diario WHERE fecha < ${HOY} - $1::integer`, [dias]);
    // Solo los creados hace más de `dias`: un usuario recién creado todavía no tiene uso (consumir() inserta
    // primero el usuario y después su uso del día) y no se tiene que borrar en el medio.
    const usuarios = await pool.query(
      `DELETE FROM usuarios u
       WHERE u.creado < now() - make_interval(days => $1::integer)
         AND NOT EXISTS (SELECT 1 FROM uso_diario d WHERE d.usuario = u.id)`,
      [dias],
    );
    return { usoDiario: uso.rowCount ?? 0, usuarios: usuarios.rowCount ?? 0 };
  };
}

// Corre `limpiar` ahora y cada `intervaloMs`. Un error no tira la API: se loguea y se reintenta en la próxima.
// Devuelve una función para frenarla (la usan los tests y el apagado).
function programarLimpieza(limpiar, { intervaloMs = UN_DIA_MS, alFallar = (e) => console.error(`Limpieza: ${e.message}`) } = {}) {
  const correr = () =>
    Promise.resolve()
      .then(limpiar)
      .catch((error) => alFallar(error));
  correr();
  const intervalo = setInterval(correr, intervaloMs);
  intervalo.unref();
  return () => clearInterval(intervalo);
}

module.exports = { DIAS_CONSERVACION, crearLimpieza, programarLimpieza };
