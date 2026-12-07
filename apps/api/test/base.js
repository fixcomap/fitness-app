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

// La misma interfaz que el Pool de pg que usa la API (query → { rows, rowCount }).
function poolDe(db) {
  return {
    query: async (sql, params) => {
      const r = await db.query(sql, params);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    },
  };
}

async function poolDePrueba() {
  const db = await baseMigrada();
  return { db, pool: poolDe(db) };
}

module.exports = { baseMigrada, poolDe, poolDePrueba };
