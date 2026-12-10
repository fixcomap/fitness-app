// Una base de verdad para los tests: Postgres en memoria (PGlite) con todas las migraciones aplicadas, sin Docker.
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const CARPETA = path.resolve(__dirname, '../../../db/migrations');

async function baseMigrada() {
  const db = new PGlite();
  for (const archivo of fs.readdirSync(CARPETA).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(CARPETA, archivo), 'utf8'));
  }
  return db;
}

// La misma interfaz que el Pool de pg que usa la API: query → { rows, rowCount }, y connect → un cliente con
// query y release, para las transacciones. PGlite tiene una sola conexión: funciona como un pool de una, con
// turnos. Mientras un cliente la tiene (de connect a release), las demás consultas esperan, como esperaría
// una fila bloqueada en Postgres.
function poolDe(db) {
  let cola = Promise.resolve();
  // Espera su turno y devuelve con qué soltarlo.
  const turno = () => {
    let soltar;
    const listo = new Promise((resolve) => (soltar = resolve));
    const anterior = cola;
    cola = anterior.then(() => listo);
    return anterior.then(() => soltar);
  };
  const consultar = async (sql, params) => {
    const r = await db.query(sql, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  };
  return {
    query: async (sql, params) => {
      const soltar = await turno();
      try {
        return await consultar(sql, params);
      } finally {
        soltar();
      }
    },
    connect: async () => {
      const soltar = await turno();
      return { query: consultar, release: soltar };
    },
  };
}

async function poolDePrueba() {
  const db = await baseMigrada();
  return { db, pool: poolDe(db) };
}

module.exports = { baseMigrada, poolDe, poolDePrueba };
