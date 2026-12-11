// Capa de IA con clientes falsos: no se llama a ninguna IA real.
const test = require('node:test');
const assert = require('node:assert');
const { leerConfigIa, MODELOS_POR_DEFECTO } = require('../src/ia/config');
const { crearProveedor } = require('../src/ia');
const { crearProveedorGemini } = require('../src/ia/gemini');
const { crearClientesClaude, crearProveedorClaude } = require('../src/ia/claude');
const { ErrorIa, historialDesdeUsuario } = require('../src/ia/proveedor');
const {
  MINIMO_KCAL,
  SISTEMA_COACH,
  SISTEMA_FOTO,
  MANUAL_COACH,
  textoFoto,
  contextoCoach,
  diaDeSemana,
} = require('../src/ia/prompts');
const { TEXTO_CATALOGO } = require('../src/ia/catalogo');
const { TEXTO_CASEROS } = require('../src/ia/caseros');

const imagen = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const contexto = { perfil: { sexo: 'mujer' }, rutinas: [{ nombre: 'Piernas' }] };
const mensajes = [
  { rol: 'coach', texto: '¡Hola! ¿En qué te ayudo?' },
  { rol: 'usuario', texto: 'Armame una rutina' },
  { rol: 'coach', texto: '¿Cuántos días?' },
  { rol: 'usuario', texto: 'Tres' },
];

// ── Configuración ──

test('sin IA_PROVEEDOR la IA queda apagada, con los límites diarios por defecto', () => {
  const c = leerConfigIa({});
  assert.strictEqual(c.proveedor, null);
  assert.deepStrictEqual(c.limitesDiarios, { fotos: 10, mensajes: 30, consejos: 2, grasa: 2 });
});

test('gemini con clave usa los modelos por defecto o los de las variables', () => {
  const c = leerConfigIa({ IA_PROVEEDOR: 'gemini', GEMINI_API_KEY: 'x', IA_MODELO_COACH: 'otro' });
  assert.strictEqual(c.proveedor, 'gemini');
  assert.strictEqual(c.modeloFoto, MODELOS_POR_DEFECTO.gemini);
  assert.strictEqual(c.modeloCoach, 'otro');
  assert.strictEqual(c.vertex, null);
});

test('Claude usa Haiku por defecto para la foto y el coach; Opus solo si se elige por variable', () => {
  const porDefecto = leerConfigIa({ IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY: 'x' });
  assert.strictEqual(porDefecto.modeloFoto, 'claude-haiku-5-5');
  assert.strictEqual(porDefecto.modeloCoach, 'claude-haiku-5-5');
  const vertex = leerConfigIa({ IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: 'p' });
  assert.strictEqual(vertex.modeloFoto, 'claude-haiku-5-5');
  assert.strictEqual(vertex.modeloCoach, 'claude-haiku-5-5');

  const elegido = leerConfigIa({ IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY: 'x', IA_MODELO_COACH: 'claude-opus-5-5' });
  assert.strictEqual(elegido.modeloFoto, 'claude-haiku-5-5');
  assert.strictEqual(elegido.modeloCoach, 'claude-opus-5-5');
});

test('Claude sin reintento con otro modelo: un solo cliente, sin middleware de respaldo', () => {
  const clientePara = crearClientesClaude({ clave: 'x', vertex: null });
  const cliente = clientePara('claude-opus-5-5');
  assert.strictEqual(clientePara('claude-haiku-5-5'), cliente);
  assert.deepStrictEqual(cliente.middleware, []);
});

test('claude sin ANTHROPIC_API_KEY queda apagado sin romper', () => {
  const c = leerConfigIa({ IA_PROVEEDOR: 'claude' });
  assert.strictEqual(c.proveedor, null);
  assert.match(c.motivo, /ANTHROPIC_API_KEY/);
});

test('gemini con la key de AI Studio no se acepta en producción', () => {
  assert.throws(
    () => leerConfigIa({ IA_PROVEEDOR: 'gemini', GEMINI_API_KEY: 'x' }, { esProduccion: true }),
    /solo para desarrollo/,
  );
});

test('claude en producción: con ANTHROPIC_API_KEY arranca con la API de Anthropic directa', () => {
  const env = { IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY: 'clave-de-prueba' };
  const c = leerConfigIa(env, { esProduccion: true });
  delete c.limitesDiarios;
  delete c.topeDia;
  assert.deepStrictEqual(c, {
    proveedor: 'claude',
    familia: 'claude',
    modeloFoto: 'claude-haiku-5-5',
    modeloCoach: 'claude-haiku-5-5',
    clave: 'clave-de-prueba',
    vertex: null,
  });
});

test('claude en producción sin ANTHROPIC_API_KEY: la API no arranca, y el error no incluye ninguna clave', () => {
  for (const ANTHROPIC_API_KEY of [undefined, '']) {
    assert.throws(
      () => leerConfigIa({ IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY }, { esProduccion: true }),
      /^Error: Falta ANTHROPIC_API_KEY: con IA_PROVEEDOR=claude en producción es obligatoria$/,
    );
  }
});

test('Vertex: sin claves, con proyecto obligatorio y región global por defecto', () => {
  assert.throws(() => leerConfigIa({ IA_PROVEEDOR: 'vertex-claude' }), /IA_VERTEX_PROYECTO/);
  const c = leerConfigIa({ IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: 'p' }, { esProduccion: true });
  assert.strictEqual(c.familia, 'claude');
  assert.deepStrictEqual(c.vertex, { proyecto: 'p', region: 'global' });
  assert.strictEqual(c.clave, null);
});

test('producción: solo claude y vertex-claude (los de la política de privacidad); gemini, vertex-gemini y falso no', () => {
  const prod = (env) => leerConfigIa({ IA_VERTEX_PROYECTO: 'fixcomap-core', ...env }, { esProduccion: true });
  assert.strictEqual(prod({ IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY: 'x' }).proveedor, 'claude');
  assert.strictEqual(prod({ IA_PROVEEDOR: 'vertex-claude' }).proveedor, 'vertex-claude');
  for (const env of [{ IA_PROVEEDOR: 'vertex-gemini' }, { IA_PROVEEDOR: 'gemini', GEMINI_API_KEY: 'x' }, { IA_PROVEEDOR: 'falso' }]) {
    assert.throws(() => prod(env), /solo para desarrollo: en producción se usa claude o vertex-claude$/);
  }
});

test('vertex-gemini sigue sirviendo en desarrollo', () => {
  const c = leerConfigIa({ IA_PROVEEDOR: 'vertex-gemini', IA_VERTEX_PROYECTO: 'fixcomap-core' });
  assert.strictEqual(c.proveedor, 'vertex-gemini');
  assert.strictEqual(c.familia, 'gemini');
  assert.deepStrictEqual(c.vertex, { proyecto: 'fixcomap-core', region: 'global' });
});

test('vertex-claude: la configuración de producción, sin clave aunque haya ANTHROPIC_API_KEY', () => {
  const env = { IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: 'fixcomap-core', ANTHROPIC_API_KEY: 'no-se-usa' };
  const c = leerConfigIa(env, { esProduccion: true });
  delete c.limitesDiarios;
  delete c.topeDia;
  assert.deepStrictEqual(c, {
    proveedor: 'vertex-claude',
    familia: 'claude',
    modeloFoto: 'claude-haiku-5-5',
    modeloCoach: 'claude-haiku-5-5',
    clave: null,
    vertex: { proyecto: 'fixcomap-core', region: 'global' },
  });
});

test('Vertex: la región se puede elegir (global, us, eu); vacía queda global', () => {
  const vertex = (proveedor, IA_VERTEX_REGION) =>
    leerConfigIa({ IA_PROVEEDOR: proveedor, IA_VERTEX_PROYECTO: ' p ', IA_VERTEX_REGION }).vertex;
  assert.deepStrictEqual(vertex('vertex-claude', ''), { proyecto: 'p', region: 'global' });
  assert.deepStrictEqual(vertex('vertex-claude', ' eu '), { proyecto: 'p', region: 'eu' });
  assert.deepStrictEqual(vertex('vertex-claude', 'us'), { proyecto: 'p', region: 'us' });
  // Gemini sí acepta una región puntual.
  assert.deepStrictEqual(vertex('vertex-gemini', 'europe-west1'), { proyecto: 'p', region: 'europe-west1' });
});

test('vertex-claude con una región puntual no arranca: Haiku 5.5 solo está en global, us o eu', () => {
  const env = { IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: 'p', IA_VERTEX_REGION: 'europe-west1' };
  assert.throws(() => leerConfigIa(env), /europe-west1 no sirve con vertex-claude.*usá eu/);
});

test('Vertex: región con formato inválido o proyecto en blanco no arrancan', () => {
  for (const IA_VERTEX_REGION of ['Europe', 'europe west1', 'https://algo']) {
    const env = { IA_PROVEEDOR: 'vertex-gemini', IA_VERTEX_PROYECTO: 'p', IA_VERTEX_REGION };
    assert.throws(() => leerConfigIa(env), /IA_VERTEX_REGION inválida/);
  }
  assert.throws(() => leerConfigIa({ IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: '  ' }), /IA_VERTEX_PROYECTO/);
});

test('proveedor desconocido o límites inválidos: la API no arranca', () => {
  assert.throws(() => leerConfigIa({ IA_PROVEEDOR: 'otro' }));
  assert.throws(() => leerConfigIa({ IA_LIMITE_FOTOS_DIA: '0' }));
  assert.throws(() => leerConfigIa({ IA_LIMITE_MENSAJES_DIA: 'muchos' }));
  assert.deepStrictEqual(leerConfigIa({ IA_LIMITE_FOTOS_DIA: '3' }).limitesDiarios, {
    fotos: 3,
    mensajes: 30,
    consejos: 2,
    grasa: 2,
  });
  assert.strictEqual(leerConfigIa({ IA_LIMITE_CONSEJOS_DIA: '5' }).limitesDiarios.consejos, 5);
  assert.throws(() => leerConfigIa({ IA_LIMITE_CONSEJOS_DIA: '0' }), /IA_LIMITE_CONSEJOS_DIA/);
  assert.strictEqual(leerConfigIa({ IA_LIMITE_GRASA_MES: '4' }).limitesDiarios.grasa, 4);
  assert.throws(() => leerConfigIa({ IA_LIMITE_GRASA_MES: '0' }), /IA_LIMITE_GRASA_MES/);
});

test('crearProveedor: null si está apagada; arma el pedido sin conectarse', () => {
  assert.strictEqual(crearProveedor(leerConfigIa({})), null);
  const gemini = crearProveedor(leerConfigIa({ IA_PROVEEDOR: 'gemini', GEMINI_API_KEY: 'x' }));
  assert.strictEqual(gemini.nombre, 'gemini');
  const claude = crearProveedor(leerConfigIa({ IA_PROVEEDOR: 'claude', ANTHROPIC_API_KEY: 'x' }));
  assert.strictEqual(claude.nombre, 'claude');
});

// ── Prompts ──

test('el prompt de la foto pide comida argentina, porciones conservadoras y no inventar', () => {
  assert.match(SISTEMA_FOTO, /milanesa/);
  assert.match(SISTEMA_FOTO, /empanada/);
  // Nombres como se dicen en Argentina, y el del casero tal cual si coincide.
  assert.match(SISTEMA_FOTO, /español rioplatense, como se dicen en Argentina: chipá \(no pão de queijo\)/);
  assert.match(SISTEMA_FOTO, /fideos con salsa blanca \(no fettuccine alfredo\), fideos con tuco, ravioles con crema/);
  assert.match(SISTEMA_FOTO, /Si una comida de la lista de la app es esa misma comida, usá su nombre tal cual/);
  assert.match(SISTEMA_FOTO, /conservadoras/);
  assert.match(SISTEMA_FOTO, /No agregues nada que no se vea/);
  // Ingredientes solo en platos compuestos, sumando el plato y con los nombres de la base.
  // Los platos armados se desglosan siempre; lo que coincide con un casero (y no es armado) va entero.
  assert.match(SISTEMA_FOTO, /\(tarta, pizza, empanada, hamburguesa, sándwich, tostado, guiso, ensalada, wok, fideos con salsa, etc\.\) se desglosa siempre/);
  assert.match(SISTEMA_FOTO, /aunque no se vean todos y aunque esté en la lista de comidas de la app/);
  assert.match(SISTEMA_FOTO, /tarta de jamón y queso: tapa de tarta, jamón cocido, queso, huevo/);
  assert.match(SISTEMA_FOTO, /va entero, sin ingredientes: ese valor ya está medido como se come/);
  assert.match(SISTEMA_FOTO, /Los alimentos simples \(una fruta, arroz, huevo duro, una bebida\) van sin ingredientes/);
  assert.match(SISTEMA_FOTO, /Calculá primero los ingredientes/);
  assert.match(SISTEMA_FOTO, /la suma exacta de los de sus ingredientes/);
  assert.match(SISTEMA_FOTO, /lista de comidas de la app/);
  assert.strictEqual(textoFoto('almuerzo'), 'Estimá qué hay en esta foto y cuánto. Es el almuerzo.');
  assert.strictEqual(textoFoto(null), 'Estimá qué hay en esta foto y cuánto.');
});

test('el prompt del coach tiene los mínimos de kcal y la derivación a un profesional', () => {
  assert.deepStrictEqual(MINIMO_KCAL, { hombre: 1500, mujer: 1200 });
  assert.match(SISTEMA_COACH, /1500 kcal por día a un hombre/);
  assert.match(SISTEMA_COACH, /1200 kcal a una mujer/);
  assert.match(SISTEMA_COACH, /déficits extremos/);
  assert.match(SISTEMA_COACH, /consultar a un profesional/);
  assert.match(SISTEMA_COACH, /rioplatense/);
});

test('diaDeSemana: el día de una fecha AAAA-MM-DD, o null si no existe', () => {
  assert.strictEqual(diaDeSemana('2026-11-21'), 'sábado');
  assert.strictEqual(diaDeSemana('2026-11-23'), 'lunes');
  assert.strictEqual(diaDeSemana('2024-02-29'), 'jueves');
  for (const mala of ['2026-02-30', '2026-13-01', '21/11/2026', '', undefined]) {
    assert.strictEqual(diaDeSemana(mala), null);
  }
});

test('el contexto del coach suma el día de la semana a hoy', () => {
  const datos = (texto) => JSON.parse(texto.slice(texto.indexOf('\n') + 1));
  assert.deepStrictEqual(datos(contextoCoach({ hoy: '2026-11-26', perfil: {} })), {
    hoy: '2026-11-26',
    perfil: {},
    diaHoy: 'jueves',
    equiposDisponibles: 'todos',
  });
  assert.strictEqual(datos(contextoCoach({ hoy: '2026-02-30' })).diaHoy, undefined);
});

test('el contexto del coach suma el día de la semana a cada día de ultimos7Dias', () => {
  const datos = (texto) => JSON.parse(texto.slice(texto.indexOf('{')));
  const r = datos(
    contextoCoach({
      perfil: { sexo: 'hombre' },
      ultimos7Dias: [
        { fecha: '2026-11-21', kcal: 2150 },
        { fecha: '2026-11-22', kcal: 1980, pasos: 3900 },
      ],
    }),
  );
  assert.deepStrictEqual(r.ultimos7Dias, [
    { fecha: '2026-11-21', dia: 'sábado', kcal: 2150 },
    { fecha: '2026-11-22', dia: 'domingo', kcal: 1980, pasos: 3900 },
  ]);
  assert.deepStrictEqual(r.perfil, { sexo: 'hombre' });
  // Sin ultimos7Dias el contexto va igual.
  assert.deepStrictEqual(datos(contextoCoach({ perfil: {} })), { perfil: {}, equiposDisponibles: 'todos' });
});

test('el contexto del coach dice qué equipos hay donde entrena', () => {
  const equipos = (lugar) => {
    const texto = contextoCoach({ perfil: lugar ? { lugar } : {} });
    return JSON.parse(texto.slice(texto.indexOf('{'))).equiposDisponibles;
  };
  assert.strictEqual(equipos('gym'), 'todos');
  assert.deepStrictEqual(equipos('casa-mancuernas'), ['mancuernas', 'peso-corporal', 'bandas']);
  assert.deepStrictEqual(equipos('peso-corporal'), ['peso-corporal', 'bandas']);
  // Perfiles de antes, sin lugar: gym completo.
  assert.strictEqual(equipos(null), 'todos');
});

test('el prompt del coach ajusta por nivel y pide nivel y lugar si faltan', () => {
  assert.match(SISTEMA_COACH, /principiante: 4 o 5 ejercicios por día, nunca más/);
  assert.match(SISTEMA_COACH, /de 2 a 3 series por ejercicio/);
  assert.match(SISTEMA_COACH, /no lleve las series al fallo/);
  assert.match(SISTEMA_COACH, /más de 10 series semanales por cada músculo grande/);
  assert.match(SISTEMA_COACH, /al menos 2 veces por semana/);
  assert.match(SISTEMA_COACH, /cerca del fallo/);
  assert.match(SISTEMA_COACH, /Si el perfil no trae "nivel" o "lugar"/);
  assert.match(SISTEMA_COACH, /Usá únicamente ejercicios con esos equipos/);
});

test('el prompt del coach: sin cifras fuera del manual o del contexto; alimentos con peso crudo o cocido', () => {
  assert.match(SISTEMA_COACH, /Esos salen del manual o del contexto/);
  assert.match(SISTEMA_COACH, /si el peso es crudo o cocido/);
});

test('el prompt del coach: el aviso de salud solo cuando la pregunta lo amerita', () => {
  assert.match(
    SISTEMA_COACH,
    /El aviso de consultar a un profesional va solo si la pregunta toca suplementos, una dieta restrictiva .*, dolor o una lesión, o medicación/,
  );
  assert.match(SISTEMA_COACH, /no agregues avisos genéricos/);
});

test('el prompt del coach: no pregunta datos que ya están en el perfil', () => {
  assert.match(SISTEMA_COACH, /No preguntes datos que ya están en el perfil/);
  assert.match(SISTEMA_COACH, /no preguntes si la prioridad es bajar grasa o ganar músculo/);
});

test('el prompt del coach: si el usuario dice cuánto duran sus sesiones, lo comenta', () => {
  assert.match(SISTEMA_COACH, /Si el usuario menciona cuánto duran sus sesiones/);
  assert.match(SISTEMA_COACH, /comentalo en la misma respuesta/);
  assert.match(SISTEMA_COACH, /No inventes una duración ideal/);
});

test('el prompt del coach: suplementos sin dosis personalizadas, menores derivados y el manual primero', () => {
  assert.match(SISTEMA_COACH, /No des dosis personalizadas/);
  assert.match(SISTEMA_COACH, /menor de 18 años/);
  assert.match(SISTEMA_COACH, /embarazo, la lactancia o una medicación/);
  assert.match(SISTEMA_COACH, /priorizá el manual/);
  assert.match(SISTEMA_COACH, /nombrá la fuente/);
  assert.match(MANUAL_COACH, /^# Manual del coach de UnaMás/);
});

test('el historial para la IA arranca con un mensaje del usuario', () => {
  assert.deepStrictEqual(historialDesdeUsuario(mensajes), mensajes.slice(1));
  assert.deepStrictEqual(historialDesdeUsuario([{ rol: 'coach', texto: 'hola' }]), []);
});

// ── Gemini ──

function clienteGemini(respuesta) {
  const pedidos = [];
  return {
    pedidos,
    models: {
      generateContent: async (pedido) => {
        pedidos.push(pedido);
        return respuesta;
      },
    },
  };
}

const respuestaGemini = (texto, finishReason = 'STOP') => ({
  candidates: [{ finishReason }],
  text: texto,
  usageMetadata: {
    promptTokenCount: 1000,
    cachedContentTokenCount: 600,
    candidatesTokenCount: 200,
    thoughtsTokenCount: 50,
  },
});

test('Gemini: manda la foto con el prompt y lee JSON y tokens (con los de razonamiento)', async () => {
  const cliente = clienteGemini(respuestaGemini('{"items":[]}'));
  const ia = crearProveedorGemini({ cliente, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  const r = await ia.analizarFoto(imagen, { comida: 'cena' });
  assert.deepStrictEqual(r, {
    datos: { items: [] },
    uso: { entrada: 1000, cacheLectura: 600, cacheEscritura: 0, salida: 250 },
    modelo: 'm-foto',
  });

  const [pedido] = cliente.pedidos;
  assert.strictEqual(pedido.model, 'm-foto');
  // Instrucciones y lista de caseros juntas, fijas: Gemini cachea el prefijo repetido.
  assert.strictEqual(pedido.config.systemInstruction, `${SISTEMA_FOTO}\n\n${TEXTO_CASEROS}`);
  assert.strictEqual(pedido.config.responseMimeType, 'application/json');
  assert.strictEqual(pedido.config.responseJsonSchema.type, 'object');
  assert.strictEqual(pedido.config.responseJsonSchema.$schema, undefined);
  const [foto, texto] = pedido.contents[0].parts;
  assert.deepStrictEqual(foto, { inlineData: { mimeType: 'image/jpeg', data: imagen.toString('base64') } });
  assert.strictEqual(texto.text, textoFoto('cena'));
});

test('Gemini: el coach manda el historial con roles user/model y el contexto en las instrucciones', async () => {
  const cliente = clienteGemini(respuestaGemini('{"texto":"Dale","acciones":[]}'));
  const ia = crearProveedorGemini({ cliente, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  const r = await ia.responderCoach(mensajes, contexto);
  assert.deepStrictEqual(r.datos, { texto: 'Dale', acciones: [] });

  const [pedido] = cliente.pedidos;
  assert.strictEqual(pedido.model, 'm-coach');
  assert.deepStrictEqual(
    pedido.contents.map((c) => c.role),
    ['user', 'model', 'user'],
  );
  // Lo fijo primero (instrucciones, manual y catálogo) y el contexto al final.
  const sistema = pedido.config.systemInstruction;
  assert.ok(sistema.startsWith(`${SISTEMA_COACH}\n\n${MANUAL_COACH}\n\n${TEXTO_CATALOGO}\n\n`));
  assert.ok(sistema.endsWith(contextoCoach(contexto)));
});

test('Gemini: bloqueo, respuesta cortada o JSON inválido son ErrorIa', async () => {
  const casos = [
    [respuestaGemini('', 'SAFETY'), 'rechazo'],
    [{ candidates: [] }, 'rechazo'],
    [respuestaGemini('{"items":', 'MAX_TOKENS'), 'incompleta'],
    [respuestaGemini('no es json'), 'formato'],
  ];
  for (const [respuesta, tipo] of casos) {
    const ia = crearProveedorGemini({ cliente: clienteGemini(respuesta), modeloFoto: 'm', modeloCoach: 'm' });
    await assert.rejects(ia.analizarFoto(imagen), (e) => e instanceof ErrorIa && e.tipo === tipo);
  }
});

// ── Claude ──

function clientesClaude(respuesta) {
  const pedidos = [];
  const clientePara = (modelo) => ({
    messages: {
      parse: async (pedido) => {
        pedidos.push({ cliente: modelo, ...pedido });
        return respuesta;
      },
    },
  });
  return { pedidos, clientePara };
}

const respuestaClaude = (parsed_output, stop_reason = 'end_turn') => ({
  model: 'claude-x',
  stop_reason,
  parsed_output,
  usage: { input_tokens: 800, cache_read_input_tokens: 200, cache_creation_input_tokens: 100, output_tokens: 300 },
});

test('Claude: manda la foto en base64 con salida estructurada y lee tokens', async () => {
  const { pedidos, clientePara } = clientesClaude(respuestaClaude({ items: [] }));
  const ia = crearProveedorClaude({ clientePara, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  const r = await ia.analizarFoto(imagen, { comida: 'desayuno' });
  assert.deepStrictEqual(r, {
    datos: { items: [] },
    uso: { entrada: 1100, cacheLectura: 200, cacheEscritura: 100, salida: 300 },
    modelo: 'claude-x',
  });

  const [pedido] = pedidos;
  assert.strictEqual(pedido.cliente, 'm-foto');
  assert.strictEqual(pedido.model, 'm-foto');
  // La lista de caseros va después de las instrucciones, con el punto de caché al final.
  assert.deepStrictEqual(pedido.system, [
    { type: 'text', text: SISTEMA_FOTO },
    { type: 'text', text: TEXTO_CASEROS, cache_control: { type: 'ephemeral' } },
  ]);
  assert.ok(pedido.output_config.format);
  const [foto, texto] = pedido.messages[0].content;
  assert.deepStrictEqual(foto.source, { type: 'base64', media_type: 'image/jpeg', data: imagen.toString('base64') });
  assert.strictEqual(texto.text, textoFoto('desayuno'));
});

test('Claude: el coach manda el historial, el manual cacheado y el contexto aparte', async () => {
  const { pedidos, clientePara } = clientesClaude(respuestaClaude({ texto: 'Dale', acciones: [] }));
  const ia = crearProveedorClaude({ clientePara, modeloFoto: 'm-foto', modeloCoach: 'm-coach' });
  await ia.responderCoach(mensajes, contexto);
  const [pedido] = pedidos;
  assert.deepStrictEqual(
    pedido.messages.map((m) => m.role),
    ['user', 'assistant', 'user'],
  );
  // Un solo punto de caché, al final del catálogo: cubre instrucciones, manual y catálogo.
  assert.deepStrictEqual(pedido.system.slice(0, 3), [
    { type: 'text', text: SISTEMA_COACH },
    { type: 'text', text: MANUAL_COACH },
    { type: 'text', text: TEXTO_CATALOGO, cache_control: { type: 'ephemeral' } },
  ]);
  // El contexto va después del punto de caché y sin cache_control: cambia en cada pedido.
  assert.strictEqual(pedido.system.length, 4);
  assert.ok(pedido.system[3].text.includes('"Piernas"'));
  assert.strictEqual(pedido.system[3].cache_control, undefined);
});

test('Claude: rechazo, respuesta cortada o sin JSON son ErrorIa', async () => {
  const casos = [
    [respuestaClaude(null, 'refusal'), 'rechazo'],
    [respuestaClaude(null, 'max_tokens'), 'incompleta'],
    [respuestaClaude(null), 'formato'],
  ];
  for (const [respuesta, tipo] of casos) {
    const { clientePara } = clientesClaude(respuesta);
    const ia = crearProveedorClaude({ clientePara, modeloFoto: 'm', modeloCoach: 'm' });
    await assert.rejects(ia.analizarFoto(imagen), (e) => e instanceof ErrorIa && e.tipo === tipo);
  }
});

// ── Claude en Vertex: el pedido que arma el SDK de verdad, con fetch y credenciales falsas ──

// Como las credenciales de Application Default Credentials, pero sin red.
const credencialesFalsas = {
  projectId: null,
  getRequestHeaders: async () => new Headers({ authorization: 'Bearer t' }),
};

// fetch falso: responde en orden con { estado, cuerpo } (repite el último) y guarda cada pedido.
function fetchFalso(respuestas) {
  const pedidos = [];
  const fetch = async (url, init) => {
    pedidos.push({ url: String(url), headers: new Headers(init.headers), cuerpo: JSON.parse(init.body) });
    const { estado = 200, cuerpo } = respuestas[Math.min(pedidos.length, respuestas.length) - 1];
    return new Response(JSON.stringify(cuerpo), {
      status: estado,
      headers: { 'content-type': 'application/json', 'retry-after-ms': '0' },
    });
  };
  return { pedidos, fetch };
}

const mensajeClaude = (datos) => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'text', text: JSON.stringify(datos) }],
  stop_reason: 'end_turn',
  usage: { input_tokens: 50, cache_read_input_tokens: 4000, cache_creation_input_tokens: 0, output_tokens: 20 },
});
const saturado = { estado: 529, cuerpo: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } };
const coachBien = { cuerpo: mensajeClaude({ texto: 'Dale', acciones: [] }) };

function claudeEnVertex(region, respuestas) {
  const { pedidos, fetch } = fetchFalso(respuestas);
  const env = { IA_PROVEEDOR: 'vertex-claude', IA_VERTEX_PROYECTO: 'fixcomap-core', IA_VERTEX_REGION: region };
  const config = leerConfigIa(env, { esProduccion: true });
  const clientePara = crearClientesClaude(config, { fetch, authClient: credencialesFalsas });
  const ia = crearProveedorClaude({ clientePara, modeloFoto: config.modeloFoto, modeloCoach: config.modeloCoach });
  return { ia, pedidos, cliente: clientePara(config.modeloCoach) };
}

test('Claude en Vertex: mismo límite de tiempo y un solo reintento que con clave', () => {
  const { cliente } = claudeEnVertex('global', []);
  assert.strictEqual(cliente.timeout, 60 * 1000);
  assert.strictEqual(cliente.maxRetries, 1);
  const conClave = crearClientesClaude({ clave: 'x', vertex: null })('m');
  assert.strictEqual(conClave.timeout, cliente.timeout);
  assert.strictEqual(conClave.maxRetries, cliente.maxRetries);
});

test('Claude en Vertex: va al endpoint de la región con Haiku 5.5 y el token de Google, sin clave', async () => {
  const bases = {
    global: 'https://aiplatform.googleapis.com/v1/projects/fixcomap-core/locations/global',
    eu: 'https://aiplatform.eu.rep.googleapis.com/v1/projects/fixcomap-core/locations/eu',
  };
  for (const [region, base] of Object.entries(bases)) {
    const { ia, pedidos } = claudeEnVertex(region, [coachBien]);
    await ia.responderCoach(mensajes, contexto);
    const [pedido] = pedidos;
    assert.strictEqual(pedido.url, `${base}/publishers/anthropic/models/claude-haiku-5-5:rawPredict`);
    assert.strictEqual(pedido.headers.get('authorization'), 'Bearer t');
    assert.strictEqual(pedido.headers.get('x-api-key'), null);
    // Vertex lleva el modelo en la URL y la versión de la API en el cuerpo.
    assert.strictEqual(pedido.cuerpo.model, undefined);
    assert.ok(pedido.cuerpo.anthropic_version);
  }
});

test('Claude en Vertex: caché del prefijo fijo, salida estructurada y uso, como con clave', async () => {
  const consejo = { texto: 'Hoy toca piernas', destino: 'entreno' };
  const { ia, pedidos } = claudeEnVertex('global', [{ cuerpo: mensajeClaude(consejo) }]);
  const ctx = { ...contexto, rutinas: [{ nombre: 'Piernas', dias: [1] }] };
  const r = await ia.darConsejo(ctx, { consejosAnteriores: [], hora: 9 });

  const { cuerpo } = pedidos[0];
  assert.strictEqual(cuerpo.max_tokens, 16000);
  assert.deepStrictEqual(cuerpo.system.slice(0, 3), [
    { type: 'text', text: SISTEMA_COACH },
    { type: 'text', text: MANUAL_COACH },
    { type: 'text', text: TEXTO_CATALOGO, cache_control: { type: 'ephemeral' } },
  ]);
  assert.strictEqual(cuerpo.output_config.format.type, 'json_schema');
  assert.strictEqual(cuerpo.output_config.format.schema.type, 'object');
  assert.deepStrictEqual(r.datos, consejo);
  assert.deepStrictEqual(r.uso, { entrada: 4050, cacheLectura: 4000, cacheEscritura: 0, salida: 20 });
});

test('Claude en Vertex: si está saturado reintenta una vez, y después devuelve el error', async () => {
  const unaVez = claudeEnVertex('global', [saturado, coachBien]);
  assert.strictEqual((await unaVez.ia.responderCoach(mensajes, contexto)).datos.texto, 'Dale');
  assert.strictEqual(unaVez.pedidos.length, 2);

  const siempre = claudeEnVertex('global', [saturado]);
  await assert.rejects(siempre.ia.responderCoach(mensajes, contexto), (e) => e.status === 529);
  assert.strictEqual(siempre.pedidos.length, 2);
});

test('Claude: JSON que no cumple el esquema es ErrorIa de formato (el SDK lo envuelve en AnthropicError)', async () => {
  const { ia } = claudeEnVertex('global', [{ cuerpo: mensajeClaude({ otra: 'cosa' }) }]);
  await assert.rejects(ia.responderCoach(mensajes, contexto), (e) => e instanceof ErrorIa && e.tipo === 'formato');
});
