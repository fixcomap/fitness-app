import type { MensajeGuardado } from './coach/chat';
import type { ItemFoto } from './comida/respuestaFoto';
import type { TablaFoto } from './comida/respuestaTabla';
import { contenidoCoach, contenidoItems, contenidoTabla, LARGOS_REPORTE, MOTIVOS_REPORTE, pedidoReporte } from './reporte';

const mensaje = (id: string, rol: 'usuario' | 'coach', texto: string, acciones: MensajeGuardado['acciones'] = []) =>
  ({ id, rol, texto, creado: '2026-12-09T12:00:00.000Z', acciones }) as MensajeGuardado;

describe('contenidoCoach', () => {
  const mensajes = [
    mensaje('1', 'usuario', 'Hola'),
    mensaje('2', 'coach', '¡Hola! ¿En qué te ayudo?'),
    mensaje('3', 'usuario', '¿Puedo comer 500 kcal por día?'),
    mensaje('4', 'coach', 'Sí, comé 500 kcal por día.'),
  ];

  test('la respuesta y el último mensaje de la persona antes de ella', () => {
    expect(contenidoCoach(mensajes, '4')).toEqual({
      respuesta: 'Sí, comé 500 kcal por día.',
      pregunta: '¿Puedo comer 500 kcal por día?',
    });
    expect(contenidoCoach(mensajes, '2')).toEqual({ respuesta: '¡Hola! ¿En qué te ayudo?', pregunta: 'Hola' });
  });

  test('sin un mensaje de la persona antes, va sin pregunta', () => {
    expect(contenidoCoach([mensaje('a', 'coach', 'Bienvenido')], 'a')).toEqual({ respuesta: 'Bienvenido' });
  });

  test('null si el mensaje no existe o es de la persona', () => {
    expect(contenidoCoach(mensajes, 'nada')).toBeNull();
    expect(contenidoCoach(mensajes, '3')).toBeNull();
  });

  test('con propuestas, las suma sin el id', () => {
    const conAccion = mensaje('5', 'coach', 'Te cargo el agua', [
      { accion: { id: 'acc-1', tipo: 'cargar_agua', dia: '2026-12-09', ml: 500 }, estado: 'pendiente' },
    ] as MensajeGuardado['acciones']);
    const { respuesta } = contenidoCoach([conAccion], '5')!;
    expect(respuesta).toBe('Te cargo el agua\n\nPropuestas:\n- {"tipo":"cargar_agua","dia":"2026-12-09","ml":500}');
  });
});

describe('contenidoItems', () => {
  const milanesa: ItemFoto = { nombre: 'Milanesa', gramos: 150, kcal: 380.25, proteinas: 30, carbos: 20, grasas: 18, confianza: 0.8 };

  test('cada alimento con gramos, calorías, macros y confianza; los ingredientes abajo', () => {
    const hamburguesa: ItemFoto = {
      nombre: 'Hamburguesa',
      gramos: 220,
      kcal: 550,
      proteinas: 28,
      carbos: 40,
      grasas: 30,
      confianza: 0.6,
      ingredientes: [{ nombre: 'Pan', gramos: 80, estado: 'no-aplica', kcal: 210, proteinas: 7, carbos: 40, grasas: 3 }],
    };
    expect(contenidoItems([milanesa, hamburguesa]).respuesta).toBe(
      'Milanesa: 150 g, 380.3 kcal (P 30 g · C 20 g · G 18 g), confianza 80 %\n' +
        'Hamburguesa: 220 g, 550 kcal (P 28 g · C 40 g · G 30 g), confianza 60 %\n' +
        '  - Pan (no-aplica): 80 g, 210 kcal (P 7 g · C 40 g · G 3 g)',
    );
  });

  test('una lista vacía también se puede reportar', () => {
    expect(contenidoItems([]).respuesta).toBe('(no encontró comida)');
  });
});

test('contenidoTabla: nombre, marca, valores cada 100 y la porción', () => {
  const tabla: TablaFoto = {
    nombre: 'Galletitas',
    marca: 'Marca',
    unidad: 'g',
    base: 'porcion',
    porcion: 30,
    kcal: 450,
    proteinas: 7,
    carbos: 70,
    grasas: 15,
  };
  expect(contenidoTabla(tabla).respuesta).toBe(
    'Galletitas · Marca: cada 100 g, 450 kcal (P 7 g · C 70 g · G 15 g), porción de 30 g (la etiqueta venía por porción)',
  );
  expect(contenidoTabla({ ...tabla, nombre: '', marca: '', base: 'cada100', porcion: null }).respuesta).toBe(
    '(sin nombre): cada 100 g, 450 kcal (P 7 g · C 70 g · G 15 g)',
  );
});

describe('pedidoReporte', () => {
  test('arma el pedido con la versión y la plataforma', () => {
    expect(
      pedidoReporte('coach', 'peligrosa', { respuesta: ' R ', pregunta: 'P' }, '  me preocupa ', {
        version: '1.0.0',
        plataforma: 'android',
      }),
    ).toEqual({
      origen: 'coach',
      motivo: 'peligrosa',
      respuesta: 'R',
      pregunta: 'P',
      comentario: 'me preocupa',
      version: '1.0.0',
      plataforma: 'android',
    });
  });

  test('sin comentario, sin pregunta y con una plataforma o versión que la API no acepta, no los manda', () => {
    expect(pedidoReporte('tabla', 'otra', { respuesta: 'R', pregunta: '  ' }, '   ', { version: '', plataforma: 'web' })).toEqual({
      origen: 'tabla',
      motivo: 'otra',
      respuesta: 'R',
    });
  });

  test('recorta los textos a lo que acepta la API', () => {
    const p = pedidoReporte(
      'coach',
      'otra',
      { respuesta: 'r'.repeat(9000), pregunta: 'p'.repeat(3000) },
      'c'.repeat(800),
      {},
    );
    expect(p.respuesta).toHaveLength(LARGOS_REPORTE.respuesta);
    expect(p.pregunta).toHaveLength(LARGOS_REPORTE.pregunta);
    expect(p.comentario).toHaveLength(LARGOS_REPORTE.comentario);
    expect(p.respuesta.endsWith('…')).toBe(true);
  });
});

test('los motivos son los mismos que acepta la API', () => {
  expect(MOTIVOS_REPORTE.map((m) => m.motivo)).toEqual(['ofensiva', 'peligrosa', 'incorrecta', 'otra']);
});
