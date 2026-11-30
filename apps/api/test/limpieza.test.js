const test = require('node:test');
const assert = require('node:assert');
const { DIAS_CONSERVACION, crearLimpieza, programarLimpieza } = require('../src/limpieza');

// Pool falso: guarda las consultas y responde con rowCount.
function poolFalso(rowCount = 0) {
  const consultas = [];
  return {
    consultas,
    query: async (sql, params) => {
      consultas.push({ sql, params });
      return { rows: [], rowCount };
    },
  };
}

test('se conservan 90 días', () => {
  assert.strictEqual(DIAS_CONSERVACION, 90);
});

test('limpiar borra el uso diario de más de 90 días (día de Argentina)', async () => {
  const pool = poolFalso(3);
  const r = await crearLimpieza(pool)();
  const [uso] = pool.consultas;
  assert.match(uso.sql, /^DELETE FROM uso_diario WHERE fecha < .*America\/Argentina\/Buenos_Aires.* - \$1::integer$/);
  assert.deepStrictEqual(uso.params, [90]);
  assert.deepStrictEqual(r, { usoDiario: 3, usuarios: 3 });
});

test('limpiar borra los usuarios sin uso que se crearon hace más de 90 días, después del uso diario', async () => {
  const pool = poolFalso();
  await crearLimpieza(pool, { dias: 30 })();
  assert.strictEqual(pool.consultas.length, 2);
  const usuarios = pool.consultas[1];
  assert.match(usuarios.sql, /DELETE FROM usuarios/);
  assert.match(usuarios.sql, /creado < now\(\) - make_interval\(days => \$1::integer\)/);
  assert.match(usuarios.sql, /NOT EXISTS \(SELECT 1 FROM uso_diario d WHERE d\.usuario = u\.id\)/);
  assert.deepStrictEqual(usuarios.params, [30]);
});

test('programarLimpieza corre al arrancar y después una vez por día', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let corridas = 0;
  const frenar = programarLimpieza(async () => {
    corridas += 1;
  });
  await new Promise(setImmediate);
  assert.strictEqual(corridas, 1);

  t.mock.timers.tick(24 * 60 * 60 * 1000 - 1);
  await new Promise(setImmediate);
  assert.strictEqual(corridas, 1);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.strictEqual(corridas, 2);

  frenar();
  t.mock.timers.tick(24 * 60 * 60 * 1000);
  await new Promise(setImmediate);
  assert.strictEqual(corridas, 2);
});

test('si la limpieza falla, avisa y no tira la API', async () => {
  const errores = [];
  const frenar = programarLimpieza(
    async () => {
      throw new Error('sin conexión');
    },
    { alFallar: (e) => errores.push(e.message) },
  );
  await new Promise(setImmediate);
  frenar();
  assert.deepStrictEqual(errores, ['sin conexión']);
});
