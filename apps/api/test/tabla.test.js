const test = require('node:test');
const assert = require('node:assert');
const { leerResultadoTabla, KJ_POR_KCAL } = require('../src/ia/tabla');
const { ErrorIa } = require('../src/ia/proveedor');
const { esquemaSalidaTabla, jsonSchema } = require('../src/ia/esquemas');
const { SISTEMA_TABLA, TEXTO_TABLA } = require('../src/ia/prompts');
const { crearProveedorFalso, TABLA } = require('../src/ia/falso');
const { crearProveedorGemini } = require('../src/ia/gemini');
const { crearProveedorClaude } = require('../src/ia/claude');
const { DISPOSITIVO, iaFalsa, usoEnMemoria, conApp, jpeg } = require('./ayudas');

// Un alfajor por porción de 50 g, como las etiquetas argentinas.
const porPorcion = {
  esTabla: true,
  nombre: 'Alfajor de chocolate',
  marca: 'Guaymallén',
  unidad: 'g',
  base: 'porcion',
  porcion: 50,
  kcal: 220,
  kj: 924,
  proteinas: 2.5,
  carbos: 31,
  grasas: 9.6,
};

// ── Validación y conversión a 100 g ──

test('por porción: lo pasa a cada 100 g y dice cómo venía la etiqueta', () => {
  assert.deepStrictEqual(leerResultadoTabla(porPorcion), {
    tabla: {
      nombre: 'Alfajor de chocolate',
      marca: 'Guaymallén',
      unidad: 'g',
      base: 'porcion',
      porcion: 50,
      kcal: 440,
      proteinas: 5,
      carbos: 62,
      grasas: 19.2,
    },
  });
});

test('cada 100: no convierte, redondea y guarda la porción si la dice', () => {
  const leche = {
    ...porPorcion,
    nombre: 'Leche descremada',
    marca: '',
    unidad: 'ml',
    base: 'cada100',
    porcion: 200,
    kcal: 35.4,
    proteinas: 3.14,
    carbos: 4.96,
    grasas: 0.04,
  };
  assert.deepStrictEqual(leerResultadoTabla(leche).tabla, {
    nombre: 'Leche descremada',
    marca: '',
    unidad: 'ml',
    base: 'cada100',
    porcion: 200,
    kcal: 35,
    proteinas: 3.1,
    carbos: 5,
    grasas: 0,
  });
  assert.strictEqual(leerResultadoTabla({ ...leche, porcion: null }).tabla.porcion, null);
});

test('si solo trae kJ, las kcal salen de los kJ', () => {
  const r = leerResultadoTabla({ ...porPorcion, kcal: null, kj: 920.48 });
  assert.strictEqual(r.tabla.kcal, Math.round((920.48 / KJ_POR_KCAL) * 2));
  assert.strictEqual(r.tabla.kcal, 440);
});

test('sin tabla legible, sin kcal ni kJ, o por porción sin saber cuánto pesa: tabla null', () => {
  const casos = [
    { ...porPorcion, esTabla: false },
    { ...porPorcion, kcal: null, kj: null },
    { ...porPorcion, porcion: null },
    { ...porPorcion, porcion: 0 },
    { ...porPorcion, porcion: 5000 },
    { ...porPorcion, unidad: 'kg' },
    { ...porPorcion, base: 'porcion de 30 g' },
    { ...porPorcion, kcal: -10 },
    { ...porPorcion, grasas: '9,6' },
    { ...porPorcion, proteinas: 99999 },
  ];
  for (const caso of casos) assert.deepStrictEqual(leerResultadoTabla(caso), { tabla: null }, JSON.stringify(caso));
});

test('recorta el nombre y la marca largos', () => {
  const r = leerResultadoTabla({ ...porPorcion, nombre: `  ${'a'.repeat(80)} `, marca: 'b'.repeat(50) });
  assert.strictEqual(r.tabla.nombre.length, 60);
  assert.strictEqual(r.tabla.marca.length, 40);
});

test('si no vino un objeto es un error de formato', () => {
  for (const datos of [null, 'tabla', 3]) {
    assert.throws(() => leerResultadoTabla(datos), (e) => e instanceof ErrorIa && e.tipo === 'formato');
  }
});

test('el esquema que se le pide a la IA es un objeto con todos los campos obligatorios', () => {
  const esquema = jsonSchema(esquemaSalidaTabla);
  assert.strictEqual(esquema.type, 'object');
  assert.deepStrictEqual(
    [...esquema.required].sort(),
    ['base', 'carbos', 'esTabla', 'grasas', 'kcal', 'kj', 'marca', 'nombre', 'porcion', 'proteinas', 'unidad'],
  );
});

test('el prompt pide copiar sin estimar, la columna cada 100 si está y los totales', () => {
  assert.match(SISTEMA_TABLA, /No estimes/);
  assert.match(SISTEMA_TABLA, /copiá la de cada 100/);
  assert.match(SISTEMA_TABLA, /carbohidratos totales/);
  assert.match(SISTEMA_TABLA, /%VD/);
});

test('la tabla del proveedor falso pasa la validación: un alfajor de 440 kcal cada 100 g', async () => {
  const { datos } = await crearProveedorFalso().leerTabla(Buffer.alloc(0));
  assert.deepStrictEqual(datos, TABLA);
  assert.strictEqual(leerResultadoTabla(datos).tabla.kcal, 440);
});

// ── Proveedores ──

const imagen = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

test('Claude: manda la foto con las instrucciones de la tabla y su esquema', async () => {
  const pedidos = [];
  const clientePara = (modelo) => ({
    messages: {
      parse: async (pedido) => {
        pedidos.push({ cliente: modelo, ...pedido });
        return { model: 'claude-x', stop_reason: 'end_turn', parsed_output: TABLA, usage: { input_tokens: 1, output_tokens: 1 } };
      },
    },
  });
  const ia = crearProveedorClaude({ clientePara, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  const r = await ia.leerTabla(imagen);
  assert.deepStrictEqual(r.datos, TABLA);
  const [pedido] = pedidos;
  assert.strictEqual(pedido.model, 'm-foto');
  assert.deepStrictEqual(pedido.system, [{ type: 'text', text: SISTEMA_TABLA }]);
  assert.ok(pedido.output_config.format);
  const [foto, texto] = pedido.messages[0].content;
  assert.deepStrictEqual(foto.source, { type: 'base64', media_type: 'image/jpeg', data: imagen.toString('base64') });
  assert.strictEqual(texto.text, TEXTO_TABLA);
});

test('Gemini: manda la foto con las instrucciones de la tabla y su esquema', async () => {
  const pedidos = [];
  const cliente = {
    models: {
      generateContent: async (pedido) => {
        pedidos.push(pedido);
        return { candidates: [{ finishReason: 'STOP' }], text: JSON.stringify(TABLA), usageMetadata: {} };
      },
    },
  };
  const ia = crearProveedorGemini({ cliente, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  const r = await ia.leerTabla(imagen);
  assert.deepStrictEqual(r.datos, TABLA);
  const [pedido] = pedidos;
  assert.strictEqual(pedido.model, 'm-foto');
  assert.strictEqual(pedido.config.systemInstruction, SISTEMA_TABLA);
  assert.deepStrictEqual(pedido.config.responseJsonSchema.required.includes('porcion'), true);
  const [foto, texto] = pedido.contents[0].parts;
  assert.deepStrictEqual(foto, { inlineData: { mimeType: 'image/jpeg', data: imagen.toString('base64') } });
  assert.strictEqual(texto.text, TEXTO_TABLA);
});

// ── POST /comida/tabla ──

const conDispositivo = (id = DISPOSITIVO) => ({ 'X-Dispositivo': id, 'Content-Type': 'image/jpeg' });

test('lee la tabla y la devuelve cada 100 g', async () => {
  const ia = iaFalsa({ tabla: porPorcion });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    const foto = jpeg();
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: foto });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.tabla.kcal, 440);
    assert.strictEqual(r.body.tabla.base, 'porcion');
    assert.deepStrictEqual(ia.llamadas, [{ tipo: 'tabla', imagen: foto }]);
  });
});

test('sin tabla en la foto: 200 con tabla null, y cuenta el uso', async () => {
  const uso = usoEnMemoria();
  await conApp({ ia: iaFalsa({ tabla: { ...porPorcion, esTabla: false } }), uso }, async (pedir) => {
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body, { tabla: null });
    assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 1);
  });
});

test('comparte el límite diario con la foto del plato', async () => {
  const ia = iaFalsa({ foto: { items: [] }, tabla: porPorcion });
  await conApp({ ia, uso: usoEnMemoria(), limitesDiarios: { fotos: 2, mensajes: 30 } }, async (pedir) => {
    const opciones = { headers: conDispositivo(), cuerpo: jpeg() };
    assert.strictEqual((await pedir('POST', '/comida/foto', opciones)).status, 200);
    assert.strictEqual((await pedir('POST', '/comida/tabla', opciones)).status, 200);
    const r = await pedir('POST', '/comida/tabla', opciones);
    assert.strictEqual(r.status, 429);
    assert.match(r.body.error, /límite de 2 fotos por hoy/);
    assert.strictEqual(ia.llamadas.length, 2);
  });
});

test('las mismas validaciones de la foto: dispositivo, formato y 2 MB', async () => {
  const ia = iaFalsa({ tabla: porPorcion });
  await conApp({ ia, uso: usoEnMemoria() }, async (pedir) => {
    const sinDispositivo = await pedir('POST', '/comida/tabla', {
      headers: { 'Content-Type': 'image/jpeg' },
      cuerpo: jpeg(),
    });
    assert.strictEqual(sinDispositivo.status, 400);
    const disfrazado = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: Buffer.from('hola') });
    assert.strictEqual(disfrazado.status, 415);
    const json = await pedir('POST', '/comida/tabla', {
      headers: { 'X-Dispositivo': DISPOSITIVO, 'Content-Type': 'application/json' },
      cuerpo: '{}',
    });
    assert.strictEqual(json.status, 415);
    const grande = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg(2 * 1024 * 1024 + 1) });
    assert.strictEqual(grande.status, 413);
    assert.deepStrictEqual(grande.body, { error: 'La foto pesa más de 2 MB' });
    assert.strictEqual(ia.llamadas.length, 0);
  });
});

test('si la IA falla: 502 sin contar el uso; si no quiere: 422; con la IA apagada: 503', async () => {
  const uso = usoEnMemoria();
  await conApp({ ia: iaFalsa({ error: new Error('timeout') }), uso }, async (pedir) => {
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 502);
    assert.deepStrictEqual(r.body, { error: 'No pudimos leer la tabla, probá de nuevo en un momento' });
    assert.strictEqual(uso.usados(DISPOSITIVO, 'fotos'), 0);
  });
  await conApp({ ia: iaFalsa({ error: new ErrorIa('rechazo', 'no') }), uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 422);
  });
  await conApp({ ia: iaFalsa({ tabla: 'nada' }), uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 502);
  });
  await conApp({ ia: null, uso: usoEnMemoria() }, async (pedir) => {
    const r = await pedir('POST', '/comida/tabla', { headers: conDispositivo(), cuerpo: jpeg() });
    assert.strictEqual(r.status, 503);
  });
});
