// Las migraciones de db/migrations, aplicadas en orden sobre un Postgres en memoria (PGlite), sin Docker.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const CARPETA = path.resolve(__dirname, '../../../db/migrations');
const CUENTA = '11111111-1111-4111-8111-111111111111';
const OTRA = '22222222-2222-4222-8222-222222222222';

async function baseMigrada() {
  const db = new PGlite();
  for (const archivo of fs.readdirSync(CARPETA).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(CARPETA, archivo), 'utf8'));
  }
  return db;
}

const falla = (db, sql, params, patron) => assert.rejects(db.query(sql, params), patron);

test('las migraciones se aplican en orden sobre una base vacía', async () => {
  const db = await baseMigrada();
  const { rows } = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`);
  assert.deepStrictEqual(
    rows.map((r) => r.tablename),
    ['codigos_email', 'cuentas', 'envios_email', 'identidades', 'sesiones', 'uso_diario', 'usuarios'],
  );
});

test('cuentas: un email por cuenta y siempre en minúscula', async () => {
  const db = await baseMigrada();
  await db.query('INSERT INTO cuentas (id, email) VALUES ($1, $2)', [CUENTA, 'ana@mail.com']);
  await falla(db, 'INSERT INTO cuentas (id, email) VALUES ($1, $2)', [OTRA, 'ana@mail.com'], /unique/);
  await falla(db, 'INSERT INTO cuentas (id, email) VALUES ($1, $2)', [OTRA, 'Ana@mail.com'], /check/);
  // Sin email (por ejemplo, solo con Apple y sin compartirlo) también se puede.
  await db.query('INSERT INTO cuentas (id) VALUES ($1)', [OTRA]);
});

test('identidades: solo email, google o apple, y cada una de una sola cuenta', async () => {
  const db = await baseMigrada();
  await db.query('INSERT INTO cuentas (id) VALUES ($1), ($2)', [CUENTA, OTRA]);
  const sql = 'INSERT INTO identidades (cuenta, proveedor, sujeto) VALUES ($1, $2, $3)';
  await db.query(sql, [CUENTA, 'google', 'sub-123']);
  await falla(db, sql, [OTRA, 'google', 'sub-123'], /duplicate key/);
  await falla(db, sql, [OTRA, 'facebook', 'x'], /check/);
});

test('borrar una cuenta borra sus identidades y sesiones, y no las de otra', async () => {
  const db = await baseMigrada();
  await db.query('INSERT INTO cuentas (id) VALUES ($1), ($2)', [CUENTA, OTRA]);
  for (const [cuenta, n] of [[CUENTA, 1], [OTRA, 2]]) {
    await db.query('INSERT INTO identidades (cuenta, proveedor, sujeto) VALUES ($1, $2, $3)', [cuenta, 'email', `${n}@mail.com`]);
    await db.query(
      `INSERT INTO sesiones (id, cuenta, token_hash, vence, vence_max)
       VALUES (gen_random_uuid(), $1, $2, now(), now())`,
      [cuenta, Buffer.from([n])],
    );
  }
  await db.query('DELETE FROM cuentas WHERE id = $1', [CUENTA]);
  const quedan = async (tabla) => (await db.query(`SELECT cuenta FROM ${tabla}`)).rows.map((r) => r.cuenta);
  assert.deepStrictEqual(await quedan('identidades'), [OTRA]);
  assert.deepStrictEqual(await quedan('sesiones'), [OTRA]);
});

test('sesiones: el hash del token no se repite', async () => {
  const db = await baseMigrada();
  await db.query('INSERT INTO cuentas (id) VALUES ($1)', [CUENTA]);
  const sql = `INSERT INTO sesiones (id, cuenta, token_hash, vence, vence_max) VALUES (gen_random_uuid(), $1, $2, now(), now())`;
  await db.query(sql, [CUENTA, Buffer.from('igual')]);
  await falla(db, sql, [CUENTA, Buffer.from('igual')], /duplicate key/);
});

test('códigos: uno vigente por email y sin intentos negativos', async () => {
  const db = await baseMigrada();
  const sql = 'INSERT INTO codigos_email (email_hmac, codigo_hmac, vence, intentos) VALUES ($1, $2, now(), $3)';
  await db.query(sql, [Buffer.from('e'), Buffer.from('c'), 0]);
  await falla(db, sql, [Buffer.from('e'), Buffer.from('c2'), 0], /duplicate key/);
  await falla(db, sql, [Buffer.from('f'), Buffer.from('c'), -1], /check/);
});
