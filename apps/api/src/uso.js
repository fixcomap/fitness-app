// Usuarios (por ID de dispositivo) y su uso diario de la IA, guardado en la base.
const { z } = require('zod');

// tipo de uso -> columna de uso_diario (nunca se arma SQL con texto que venga de afuera)
const COLUMNAS = {
  fotos: 'fotos',
  mensajes: 'mensajes',
  consejos: 'consejos',
  grasa: 'grasa',
  grasaRechazos: 'grasa_rechazos',
  reportes: 'reportes',
};
const NOMBRES = {
  fotos: ['foto', 'fotos'],
  mensajes: ['mensaje', 'mensajes'],
  consejos: ['consejo', 'consejos'],
  grasa: ['estimación de grasa con foto', 'estimaciones de grasa con foto'],
  grasaRechazos: ['intento rechazado de grasa con foto', 'intentos rechazados de grasa con foto'],
  reportes: ['reporte', 'reportes'],
};
// Los que tienen límite por mes (de Argentina) en vez de por día. Se guardan igual, por día, y se suman.
const POR_MES = ['grasa', 'grasaRechazos'];
// Las columnas de los límites por día (todas menos las de POR_MES).
const COLUMNAS_POR_DIA = Object.entries(COLUMNAS)
  .filter(([tipo]) => !POR_MES.includes(tipo))
  .map(([, col]) => col);

// El día cambia a la medianoche de Argentina.
const HOY = `(now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`;
const INICIO_MES = `date_trunc('month', ${HOY})::date`;

const esquemaDispositivo = z.uuid();

// El ID de dispositivo del header X-Dispositivo (un UUID que genera la app), o null si no es válido.
function leerDispositivo(valor) {
  if (typeof valor !== 'string') return null;
  const id = valor.trim().toLowerCase();
  return esquemaDispositivo.safeParse(id).success ? id : null;
}

// Middleware: deja el usuario en req.usuario o corta con 400.
function exigirDispositivo(req, res, next) {
  const usuario = leerDispositivo(req.get('X-Dispositivo'));
  if (!usuario) return res.status(400).json({ error: 'Falta el identificador del dispositivo (X-Dispositivo)' });
  req.usuario = usuario;
  next();
}

function columna(tipo) {
  const col = COLUMNAS[tipo];
  if (!col) throw new Error(`Tipo de uso desconocido: ${tipo}`);
  return col;
}

// La respuesta 429 al llegar al límite del día (o del mes, para los de POR_MES).
function respuestaLimiteDiario(tipo, limite) {
  const [singular, plural] = NOMBRES[tipo];
  const nombre = limite === 1 ? singular : plural;
  if (POR_MES.includes(tipo)) {
    return {
      error: `Llegaste al límite de ${limite} ${nombre} por mes. El mes que viene tenés ${limite} de nuevo.`,
      limite,
      quedanMes: 0,
    };
  }
  return {
    error: `Llegaste al límite de ${limite} ${nombre} por hoy. Mañana tenés ${limite} ${nombre} de nuevo.`,
    limite,
    quedanHoy: 0,
    quedanManana: limite,
  };
}

function crearUsoDiario(pool) {
  return {
    // Suma un uso si no llegó al límite. { permitido, usados }
    async consumir(usuario, tipo, limite) {
      const col = columna(tipo);
      await pool.query('INSERT INTO usuarios (id) VALUES ($1) ON CONFLICT DO NOTHING', [usuario]);
      if (POR_MES.includes(tipo)) {
        // Suma uno al día de hoy solo si lo usado en el mes no llegó al límite. usados: los del mes.
        const { rows } = await pool.query(
          `WITH mes AS (
             SELECT COALESCE(SUM(${col}), 0)::integer AS usados FROM uso_diario
             WHERE usuario = $1 AND fecha >= ${INICIO_MES}
           )
           INSERT INTO uso_diario (usuario, fecha, ${col})
           SELECT $1, ${HOY}, 1 FROM mes WHERE mes.usados < $2
           ON CONFLICT (usuario, fecha) DO UPDATE SET ${col} = uso_diario.${col} + 1
           RETURNING (SELECT usados FROM mes) + 1 AS usados`,
          [usuario, limite],
        );
        return rows.length > 0 ? { permitido: true, usados: rows[0].usados } : { permitido: false, usados: limite };
      }
      const { rows } = await pool.query(
        `INSERT INTO uso_diario (usuario, fecha, ${col}) VALUES ($1, ${HOY}, 1)
         ON CONFLICT (usuario, fecha) DO UPDATE SET ${col} = uso_diario.${col} + 1
         WHERE uso_diario.${col} < $2
         RETURNING ${col} AS usados`,
        [usuario, limite],
      );
      return rows.length > 0 ? { permitido: true, usados: rows[0].usados } : { permitido: false, usados: limite };
    },
    // "Borrar mis datos" (DELETE /usuario): borra el uso del dispositivo salvo los contadores que todavía cuentan
    // para un límite (los de hoy y, de los que son por mes, los de este mes). Si no, borrar y volver a pedir
    // reiniciaría el límite del día. Lo que queda se borra solo con la limpieza (limpieza.js), y el usuario
    // también si no le queda nada. No falla si no existía.
    async borrar(usuario) {
      await pool.query(`DELETE FROM uso_diario WHERE usuario = $1 AND fecha < ${INICIO_MES}`, [usuario]);
      await pool.query(
        `UPDATE uso_diario SET ${COLUMNAS_POR_DIA.map((c) => `${c} = 0`).join(', ')}
         WHERE usuario = $1 AND fecha < ${HOY}`,
        [usuario],
      );
      await pool.query(
        `DELETE FROM uso_diario WHERE usuario = $1 AND ${Object.values(COLUMNAS).map((c) => `${c} = 0`).join(' AND ')}`,
        [usuario],
      );
      await pool.query(
        'DELETE FROM usuarios WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM uso_diario WHERE usuario = $1)',
        [usuario],
      );
    },
    // Devuelve un uso (cuando la IA falló y no fue culpa del usuario).
    async devolver(usuario, tipo) {
      const col = columna(tipo);
      await pool.query(
        `UPDATE uso_diario SET ${col} = ${col} - 1 WHERE usuario = $1 AND fecha = ${HOY} AND ${col} > 0`,
        [usuario],
      );
    },
    // Tope global: suma un pedido de IA del día entre todos los dispositivos si no llegó al tope. { permitido }
    async consumirGlobal(tope) {
      const { rows } = await pool.query(
        `INSERT INTO uso_global (fecha, pedidos_ia) VALUES (${HOY}, 1)
         ON CONFLICT (fecha) DO UPDATE SET pedidos_ia = uso_global.pedidos_ia + 1
         WHERE uso_global.pedidos_ia < $1
         RETURNING pedidos_ia`,
        [tope],
      );
      return { permitido: rows.length > 0 };
    },
    // Devuelve un pedido del tope global (la IA falló sin cobrar o no se llegó a llamarla).
    async devolverGlobal() {
      await pool.query(`UPDATE uso_global SET pedidos_ia = pedidos_ia - 1 WHERE fecha = ${HOY} AND pedidos_ia > 0`);
    },
  };
}

// La respuesta 503 al llegar al tope global del día: no es culpa de quien la usa, así que no habla de límites suyos.
const RESPUESTA_TOPE_GLOBAL = {
  error: 'La IA tiene mucha demanda hoy y no puede responder más pedidos. Probá de nuevo mañana.',
  motivo: 'topeGlobal',
};

module.exports = {
  HOY,
  INICIO_MES,
  POR_MES,
  RESPUESTA_TOPE_GLOBAL,
  leerDispositivo,
  exigirDispositivo,
  respuestaLimiteDiario,
  crearUsoDiario,
};
