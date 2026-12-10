const test = require('node:test');
const assert = require('node:assert');
const { INGREDIENTES, leerResultadoFoto, MAXIMO_ITEMS } = require('../src/ia/foto');
const { ErrorIa } = require('../src/ia/proveedor');
const { esquemaSalidaFoto, jsonSchema } = require('../src/ia/esquemas');
const express = require('express');
const { crearRutasIa } = require('../src/rutasIa');
const { LIMITES } = require('../src/limites');
const { LIMITES_DIARIOS_POR_DEFECTO } = require('../src/ia/config');
const { DISPOSITIVO, OTRO_DISPOSITIVO, iaFalsa, usoEnMemoria, conApp, jpeg } = require('./ayudas');

const milanesa = {
  nombre: 'Milanesa de carne',
  gramos: 150.4,
  kcal: 380.6,
  proteinas: 28.04,
  carbos: 18.26,
  grasas: 21.55,
  confianza: 0.8456,
};
const pure = { nombre: 'Puré de papas', gramos: 200, kcal: 220, proteinas: 4, carbos: 32, grasas: 8.2, confianza: 0.7 };

// ── Validación ──

test('redondea los ítems y calcula el total del lado del servidor', () => {
  const r = leerResultadoFoto({ items: [milanesa, pure], total: { kcal: 99999 } });
  assert.deepStrictEqual(r.items[0], {
    nombre: 'Milanesa de carne',
    gramos: 150,
    kcal: 381,
    proteinas: 28,
    carbos: 18.3,
    grasas: 21.6,
    confianza: 0.85,
  });
  assert.deepStrictEqual(r.total, { gramos: 350, kcal: 601, proteinas: 32, carbos: 50.3, grasas: 29.8 });
});

test('descarta los ítems inválidos o fuera de rango', () => {
  const malos = [
    { ...pure, nombre: '' },
    { ...pure, gramos: 0 },
    { ...pure, kcal: -10 },
    { ...pure, grasas: 900 },
    { ...pure, confianza: 1.5 },
    { ...pure, kcal: '220' },
    null,
  ];
  const r = leerResultadoFoto({ items: [...malos, milanesa] });
  assert.deepStrictEqual(
    r.items.map((i) => i.nombre),
    ['Milanesa de carne'],
  );
});

test('sin comida en la foto: lista vacía y total en cero', () => {
  assert.deepStrictEqual(leerResultadoFoto({ items: [] }), {
    items: [],
    total: { gramos: 0, kcal: 0, proteinas: 0, carbos: 0, grasas: 0 },
  });
});

// ── Ingredientes de un plato compuesto ──

const pan = { nombre: 'Pan integral', gramos: 80.4, estado: 'no-aplica', kcal: 200.2, proteinas: 8.04, carbos: 36, grasas: 3 };
const medalla = { nombre: 'Hamburguesa de carne', gramos: 120, estado: 'cocido', kcal: 295, proteinas: 28.8, carbos: 0, grasas: 19.1 };
const queso = { nombre: 'Queso cheddar', gramos: 20, estado: 'no-aplica', kcal: 80, proteinas: 5, carbos: 0.3, grasas: 6.6 };
const hamburguesa = {
  nombre: 'Hamburguesa con pan integral',
  gramos: 220,
  kcal: 575,
  proteinas: 41.8,
  carbos: 36.3,
  grasas: 28.7,
  confianza: 0.8,
};
const conIngredientes = (ingredientes, cambios = {}) => leerResultadoFoto({ items: [{ ...hamburguesa, ...cambios, ingredientes }] }).items[0];

test('un plato compuesto trae sus ingredientes, redondeados como los ítems', () => {
  const item = conIngredientes([pan, medalla, queso]);
  assert.strictEqual(item.ingredientes.length, 3);
  assert.deepStrictEqual(item.ingredientes[0], {
    nombre: 'Pan integral',
    estado: 'no-aplica',
    gramos: 80,
    kcal: 200,
    proteinas: 8,
    carbos: 36,
    grasas: 3,
  });
  assert.deepStrictEqual(
    item.ingredientes.map((i) => i.estado),
    ['no-aplica', 'cocido', 'no-aplica'],
  );
});

test('el plato toma gramos, kcal y macros de la suma de sus ingredientes (no de lo que dijo la IA)', () => {
  // La IA dijo 300 g y 650 kcal, pero sus ingredientes suman 220 g y 575 kcal (27 % menos: se aceptan).
  const datos = { items: [{ ...hamburguesa, gramos: 300, kcal: 650, proteinas: 50, carbos: 40, grasas: 30, ingredientes: [pan, medalla, queso] }] };
  const { items, total } = leerResultadoFoto(datos);
  const { ingredientes, ...plato } = items[0];
  assert.strictEqual(ingredientes.length, 3);
  assert.deepStrictEqual(plato, {
    nombre: 'Hamburguesa con pan integral',
    gramos: 220,
    kcal: 575,
    proteinas: 41.8,
    carbos: 36.3,
    grasas: 28.7,
    confianza: 0.8,
  });
  assert.strictEqual(total.kcal, 575);
  assert.strictEqual(total.gramos, 220);
});

test('el esquema pide los ingredientes antes que los valores del plato', () => {
  const campos = Object.keys(jsonSchema(esquemaSalidaFoto).properties.items.items.properties);
  assert.deepStrictEqual(campos.slice(0, 3), ['nombre', 'ingredientes', 'gramos']);
});

test('sin ingredientes (lista vacía o sin el campo), el ítem queda como antes: sin la clave', () => {
  assert.strictEqual('ingredientes' in conIngredientes([]), false);
  assert.strictEqual('ingredientes' in leerResultadoFoto({ items: [milanesa] }).items[0], false);
  assert.strictEqual('ingredientes' in conIngredientes('pan y carne'), false);
});

test('ingredientes no confiables: se descartan todos y el plato queda entero', () => {
  const descartados = (ingredientes, cambios) => {
    const item = conIngredientes(ingredientes, cambios);
    assert.strictEqual(item.nombre, 'Hamburguesa con pan integral');
    assert.strictEqual('ingredientes' in item, false);
  };
  descartados([pan]); // uno solo no es un plato compuesto
  descartados(Array.from({ length: INGREDIENTES.maximo + 1 }, () => ({ ...queso, gramos: 220 / 9 })));
  descartados([pan, { ...medalla, estado: 'frito' }, queso]); // uno inválido
  descartados([pan, { ...medalla, kcal: -5 }, queso]);
  descartados([pan, medalla, { ...queso, gramos: 0.2 }]); // redondeado a 0 g
  // 220 g de ingredientes, más de ±40 % de lo que la IA dijo del plato: queda el plato de la IA
  descartados([pan, medalla, queso], { gramos: 400 });
  descartados([pan, medalla, queso], { gramos: 150 });
  assert.strictEqual(conIngredientes([pan, medalla, queso], { gramos: 400 }).kcal, 575);
});

test('los gramos de los ingredientes pueden diferir hasta 40 % de los del plato', () => {
  // 220 g de ingredientes: 360 g es 39 % más y 160 g, 38 % menos
  assert.strictEqual(conIngredientes([pan, medalla, queso], { gramos: 360 }).gramos, 220);
  assert.strictEqual(conIngredientes([pan, medalla, queso], { gramos: 160 }).gramos, 220);
});

test('como mucho MAXIMO_ITEMS ítems', () => {
  const r = leerResultadoFoto({ items: Array.from({ length: MAXIMO_ITEMS + 5 }, () => pure) });
  assert.strictEqual(r.items.length, MAXIMO_ITEMS);
});

test('si no vino una lista de ítems es un error de formato', () => {
  for (const datos of [null, {}, { items: 'milanesa' }]) {
    assert.throws(
      () => leerResultadoFoto(datos),
      (e) => e instanceof ErrorIa && e.tipo === 'formato',
    );
  }
});

// ── POST /comida/foto ──

const conDispositivo = (id = DISPOSITIVO) => ({ 'X-Dispositivo': id, 'Content-Type': 'image/jpeg' });

test('analiza la foto y devuelve los ítems y el total', async () => {
  const ia = iaFalsa({ foto: { items: [milanesa] } });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    const foto = jpeg();
    const r = await pedir('POST', '/comida/foto?comida=almuerzo', { headers: conDispositivo(), cuerpo: foto });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.items[0].nombre, 'Milanesa de carne');
    assert.strictEqual(r.body.total.kcal, 381);
    assert.deepStrictEqual(ia.llamadas[0].contexto, { comida: 'almuerzo' });
    assert.deepStrictEqual(ia.llamadas[0].imagen, foto);
  });
});

test('la comida es opcional', async () => {
  const ia = iaFalsa({ foto: { items: [] } });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(ia.llamadas[0].contexto, { comida: null });
  });
});

// Parecen el principio de un JPEG (0xff 0xd8 0xff), pero son JSON.
const JSON_COMO_FOTO = [{ length: 12, 0: 255, 1: 216, 2: 255 }, [255, 216, 255, 224, 0, 0, 0, 0, 0, 0, 0, 0]];

test('un JSON (objeto o array) en vez de la foto: no se lee y da 415, sin llamar a la IA', async () => {
  const ia = iaFalsa({ foto: { items: [] } });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    for (const cuerpo of JSON_COMO_FOTO) {
      const r = await pedir('POST', '/comida/foto', {
        headers: { ...conDispositivo(), 'Content-Type': 'application/json' },
        cuerpo: JSON.stringify(cuerpo),
      });
      assert.strictEqual(r.status, 415, JSON.stringify(cuerpo));
      assert.match(r.body.error, /JPEG o PNG/);
    }
    assert.strictEqual(ia.llamadas.length, 0);
  });
});

test('si otro parser ya leyó el cuerpo (objeto o array): 400, sin llamar a la IA', async () => {
  // El parser JSON global va después de las rutas de IA; acá se pone antes para probar el chequeo.
  const ia = iaFalsa({ foto: { items: [] } });
  const app = express();
  app.use(express.json());
  app.use(crearRutasIa({ ia, uso: usoEnMemoria(), limitesDiarios: LIMITES_DIARIOS_POR_DEFECTO, limites: LIMITES }));
  const servidor = app.listen(0);
  try {
    const { port } = servidor.address();
    for (const cuerpo of JSON_COMO_FOTO) {
      const res = await fetch(`http://127.0.0.1:${port}/comida/foto`, {
        method: 'POST',
        headers: { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      assert.strictEqual(res.status, 400, JSON.stringify(cuerpo));
      assert.deepStrictEqual(await res.json(), { error: 'Cuerpo de foto inválido' });
    }
    assert.strictEqual(ia.llamadas.length, 0);
  } finally {
    servidor.close();
  }
});

test('pedidos inválidos: sin dispositivo, otra comida, ni JPEG ni PNG, o más de 2 MB', async () => {
  const ia = iaFalsa({ foto: { items: [] } });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    const sinDispositivo = await pedir('POST', '/comida/foto', {
      headers: { 'Content-Type': 'image/jpeg' },
      cuerpo: jpeg(),
    });
    assert.strictEqual(sinDispositivo.status, 400);
    assert.match(sinDispositivo.body.error, /X-Dispositivo/);

    const otraComida = await pedir('POST', '/comida/foto?comida=brunch', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(otraComida.status, 400);

    const gif = await pedir('POST', '/comida/foto', {
      headers: { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'image/gif' },
      cuerpo: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00'),
    });
    assert.strictEqual(gif.status, 415);
    assert.match(gif.body.error, /JPEG o PNG/);

    const disfrazado = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: Buffer.from('hola') });
    assert.strictEqual(disfrazado.status, 415);

    const grande = await pedir('POST', '/comida/foto', {
      headers: conDispositivo(),
      cuerpo: jpeg(2 * 1024 * 1024 + 1),
    });
    assert.strictEqual(grande.status, 413);
    assert.deepStrictEqual(grande.body, { error: 'La foto pesa más de 2 MB' });

    assert.strictEqual(ia.llamadas.length, 0);
  });
});

test('con la IA apagada responde 503', async () => {
  await conApp({ ia: null, uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 503);
  });
});

test('límite diario por usuario: 429 con el mensaje y cuántos quedan mañana', async () => {
  const ia = iaFalsa({ foto: { items: [] } });
  const uso = usoEnMemoria();
  await conApp({ ia, uso, limitesDiarios: { fotos: 2, mensajes: 30 } }, async (pedir) => {
    const pedirFoto = (id) => pedir('POST', '/comida/foto', { headers: conDispositivo(id), cuerpo: jpeg() });
    assert.strictEqual((await pedirFoto()).status, 200);
    assert.strictEqual((await pedirFoto()).status, 200);
    const r = await pedirFoto();
    assert.strictEqual(r.status, 429);
    assert.deepStrictEqual(r.body, {
      error: 'Llegaste al límite de 2 fotos por hoy. Mañana tenés 2 fotos de nuevo.',
      limite: 2,
      quedanHoy: 0,
      quedanManana: 2,
    });
    assert.strictEqual(ia.llamadas.length, 2);
    // Otro dispositivo tiene su propio límite.
    assert.strictEqual((await pedirFoto(OTRO_DISPOSITIVO)).status, 200);
  });
});

test('si la IA falla responde 502 y no cuenta el uso', async () => {
  const uso = usoEnMemoria();
  await conApp({ ia: iaFalsa({ error: new Error('timeout') }), uso }, async (pedir) => {
    const r = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 502);
    assert.deepStrictEqual(r.body, { error: 'No pudimos analizar la foto, probá de nuevo en un momento' });
    assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 0);
  });
});

test('si la IA no quiere analizar la foto responde 422', async () => {
  await conApp({ ia: iaFalsa({ error: new ErrorIa('rechazo', 'no') }), uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 422);
  });
});

test('si la IA devuelve algo sin forma responde 502', async () => {
  await conApp({ ia: iaFalsa({ foto: { platos: [] } }), uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 502);
  });
});

test('límite por IP de las rutas de IA', async () => {
  const ia = iaFalsa({ foto: { items: [] } });
  const limites = { ia: { ventanaMs: 60000, maximo: 2 } };
  await conApp({ ia, uso: usoEnMemoria(), limites }, async (pedir) => {
    const pedirFoto = () => pedir('POST', '/comida/foto', { headers: conDispositivo(), cuerpo: jpeg() });
    await pedirFoto();
    await pedirFoto();
    const r = await pedirFoto();
    assert.strictEqual(r.status, 429);
    assert.deepStrictEqual(r.body, { error: 'Demasiados pedidos, probá en un momento' });
    assert.strictEqual(ia.llamadas.length, 2);
  });
});
