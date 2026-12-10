import { ALIMENTOS_CASEROS } from '../comida/alimentos';
import type { RegistroComida } from '../comida/diario';
import type { Rutina } from '../entreno/rutinas';
import type { SesionGuardada } from '../entreno/tipos';
import type { PerfilUsuario } from '../perfil';
import pedidoEsperado from './__fixtures__/pedido-coach.json';
import {
  armarContexto,
  armarPedido,
  mensajesParaApi,
  metaParaCoach,
  pesoParaCoach,
  type DatosCoach,
  type MensajeChat,
} from './contexto';

const empanada = ALIMENTOS_CASEROS.find((a) => a.id === 'casera:empanada-carne')!;
const perfil: PerfilUsuario = {
  nombre: 'Juan',
  sexo: 'hombre',
  edad: 24,
  alturaCm: 180,
  pesoKg: 78,
  objetivoPeso: 'bajar',
  objetivo: 'hipertrofia',
  diasEntrenoPorSemana: 3,
  nivel: 'principiante',
  lugar: 'casa-mancuernas',
  kcalPersonalizadas: 1800,
  esPremium: false,
};
const registro = (id: string, dia: string, gramos: number): RegistroComida => ({
  id,
  dia,
  comida: 'almuerzo',
  alimento: empanada,
  cantidad: gramos ? { modo: 'gramos', gramos } : { modo: 'unidades', unidades: 2, porcion: 0 },
  creado: `${dia}T15:00:00.000Z`,
});
const sesion: SesionGuardada = {
  id: 's1',
  nombre: 'Full body A',
  inicio: new Date(2026, 10, 25, 19, 0).toISOString(),
  fin: new Date(2026, 10, 25, 20, 10).toISOString(),
  ejercicios: [
    { ejercicioId: 'sentadilla-barra', rango: { min: 6, max: 10 }, series: [], seriesTotales: 4 },
    { ejercicioId: 'press-banca-barra', rango: { min: 6, max: 10 }, series: [], seriesTotales: 4 },
  ],
  kcal: 410,
};
const rutina: Rutina = {
  id: 'rutina-1',
  nombre: 'Full body A',
  dias: [2, 4],
  ejercicios: [{ ejercicioId: 'sentadilla-barra', series: 4, rango: { min: 6, max: 10 } }],
};
const pasos: Record<string, number> = { '2026-11-25': 6000, '2026-11-26': 3000 };

// Jueves 26 de noviembre de 2026, 21:30 en hora local.
const datos: DatosCoach = {
  ahora: new Date(2026, 10, 26, 21, 30),
  perfil,
  diario: [registro('r1', '2026-11-26', 0), registro('r2', '2026-11-25', 150), registro('viejo', '2026-11-19', 100)],
  sesiones: [sesion],
  rutinas: [rutina],
  totalDelDia: (clave) => ({ pasos: pasos[clave] ?? 0, minutos: 0 }),
  metaPasos: 8000,
  agua: {
    tomas: [
      { id: 'a1', dia: '2026-11-26', ml: 500, creado: '2026-11-26T13:00:00.000Z', origen: 'app' },
      { id: 'a2', dia: '2026-11-25', ml: 1750, creado: '2026-11-25T20:00:00.000Z', origen: 'coach' },
    ],
    objetivoMl: 2750,
  },
  pesos: [
    { id: 'p1', dia: '2026-10-20', medido: '2026-10-20T08:00:00.000Z', kg: 81, origen: 'app' },
    { id: 'p2', dia: '2026-11-15', medido: '2026-11-15T08:00:00.000Z', kg: 80, origen: 'app' },
    { id: 'p3', dia: '2026-11-25', medido: '2026-11-25T08:00:00.000Z', kg: 79.6, origen: 'app' },
  ],
  semana: {
    actual: {
      desde: '2026-11-16',
      hasta: '2026-11-22',
      diasConComidas: 6,
      kcalPromedio: 1950,
      proteinaPromedio: 121,
      entrenos: 3,
      pasosPromedio: 7450,
      aguaPromedioMl: 2100,
      tendenciaKg: 80.1,
      cambioPesoKg: -0.3,
    },
    anterior: {
      desde: '2026-11-09',
      hasta: '2026-11-15',
      diasConComidas: 4,
      kcalPromedio: 2100,
      proteinaPromedio: 105,
      entrenos: 2,
      pasosPromedio: 6900,
      aguaPromedioMl: null,
      tendenciaKg: 80.4,
      cambioPesoKg: null,
    },
  },
  metaAdaptativa: {
    tipo: 'propuesta',
    estimacion: { dias: 28, kcalPromedio: 1950, cambioKg: -0.9, gasto: 2200, actividadPromedio: 250 },
    metaActual: 1800,
    metaNueva: 1850,
    texto: 'Comiste en promedio 1.950 kcal…',
  },
};
const usuario = (texto: string): MensajeChat => ({ rol: 'usuario', texto });
const coach = (texto: string): MensajeChat => ({ rol: 'coach', texto });

describe('mensajesParaApi', () => {
  test('manda solo los últimos 10 y arranca por uno del usuario', () => {
    // 11 mensajes alternados (u0, c1 … u10): los últimos 10 empiezan por c1, que se saca.
    const charla = Array.from({ length: 11 }, (_, i) => (i % 2 === 0 ? usuario(`u${i}`) : coach(`c${i}`)));
    const enviados = mensajesParaApi(charla);
    expect(enviados).toHaveLength(9);
    expect(enviados[0]).toEqual(usuario('u2'));
    expect(enviados.at(-1)).toEqual(usuario('u10'));
    // Si los últimos 10 ya empiezan por el usuario, van los 10.
    expect(mensajesParaApi(charla.slice(0, 10))).toEqual(charla.slice(0, 10));
  });

  test('recorta los textos al máximo de la API y saca los vacíos', () => {
    const largo = 'a'.repeat(4000);
    expect(mensajesParaApi([usuario('  hola  '), coach('   '), coach(largo)])).toEqual([
      usuario('hola'),
      coach('a'.repeat(2000)),
    ]);
  });

  test('sin mensajes del usuario no queda nada', () => {
    expect(mensajesParaApi([coach('¡Hola! Soy tu coach.')])).toEqual([]);
  });
});

describe('armarContexto', () => {
  const contexto = armarContexto(datos);

  test('hoy es la fecha local del celular', () => {
    expect(contexto.hoy).toBe('2026-11-26');
    // A las 23:59 sigue siendo el mismo día, sin importar la zona del servidor.
    expect(armarContexto({ ...datos, ahora: new Date(2026, 10, 26, 23, 59) }).hoy).toBe('2026-11-26');
  });

  test('los 7 días son hoy y los 6 anteriores, del más viejo al más nuevo', () => {
    expect(contexto.ultimos7Dias.map((d) => d.fecha)).toEqual([
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
    ]);
  });

  test('cada día resume comidas, entrenos y actividad', () => {
    const hoy = contexto.ultimos7Dias[6];
    // 2 empanadas de 90 g a 333 kcal cada 100 g.
    expect(hoy).toMatchObject({ kcal: 599, comidas: ['Empanada de carne (2 empanadas)'], entrenos: [], pasos: 3000 });
    const ayer = contexto.ultimos7Dias[5];
    expect(ayer.comidas).toEqual(['Empanada de carne (150 g)']);
    expect(ayer.entrenos).toEqual([{ nombre: 'Full body A', ejercicios: 2, duracionMin: 70 }]);
    expect(ayer.pasos).toBe(6000);
    expect(ayer.kcalActividad).toBeGreaterThan(410); // caminata + entreno
    expect(contexto.ultimos7Dias[0]).toMatchObject({ kcal: 0, comidas: [], entrenos: [], pasos: 0, kcalActividad: 0 });
  });

  test('perfil con el objetivo de kcal que usa la app y rutinas con su id', () => {
    expect(contexto.perfil).toMatchObject({ nombre: 'Juan', objetivo: 'hipertrofia', kcalObjetivo: 1800 });
    expect(contexto.perfil).not.toHaveProperty('esPremium');
    expect(contexto.rutinas).toEqual([rutina]);
    expect(contexto).not.toHaveProperty('catalogo');
  });

  test('manda el nivel y el lugar; sin elegir (perfiles de antes) no los manda', () => {
    expect(contexto.perfil).toMatchObject({ nivel: 'principiante', lugar: 'casa-mancuernas' });
    const deAntes = armarContexto({ ...datos, perfil: { ...perfil, nivel: null, lugar: null } }).perfil;
    expect(deAntes).not.toHaveProperty('nivel');
    expect(deAntes).not.toHaveProperty('lugar');
  });

  test('sin nombre no lo manda', () => {
    expect(armarContexto({ ...datos, perfil: { ...perfil, nombre: ' ' } }).perfil).not.toHaveProperty('nombre');
  });
});

describe('armarPedido', () => {
  test('null si el último mensaje no es del usuario', () => {
    expect(armarPedido([usuario('hola'), coach('¡Hola!')], datos)).toBeNull();
    expect(armarPedido([], datos)).toBeNull();
  });

  // La API valida este mismo archivo con su esquema (apps/api/test/pedidoApp.test.js).
  test('coincide con el pedido de ejemplo que valida la API', () => {
    expect(armarPedido([usuario('¿Cómo vengo esta semana?')], datos)).toEqual(pedidoEsperado);
  });
});

describe('agua', () => {
  const tomas = [
    { id: 'a', dia: '2026-11-26', ml: 250, creado: '2026-11-26T10:00:00.000Z', origen: 'app' as const },
    { id: 'b', dia: '2026-11-26', ml: 500, creado: '2026-11-26T15:00:00.000Z', origen: 'coach' as const },
    { id: 'c', dia: '2026-11-25', ml: 1000, creado: '2026-11-25T15:00:00.000Z', origen: 'app' as const },
  ];

  test('si la registra: el objetivo en el perfil y lo de cada día', () => {
    const c = armarContexto({ ...datos, agua: { tomas, objetivoMl: 2750 } });
    expect(c.perfil.objetivoAguaMl).toBe(2750);
    expect(c.ultimos7Dias.map((d) => d.aguaMl)).toEqual([0, 0, 0, 0, 0, 1000, 750]);
  });

  test('si no la registra (apagada), no va nada: el coach no la carga ni la menciona', () => {
    for (const agua of [null, undefined]) {
      const c = armarContexto({ ...datos, agua });
      expect(c.perfil).not.toHaveProperty('objetivoAguaMl');
      expect(c.ultimos7Dias.every((d) => !('aguaMl' in d))).toBe(true);
    }
  });
});

describe('peso', () => {
  const peso = (id: string, dia: string, kg: number) => ({
    id,
    dia,
    medido: `${dia}T08:00:00.000Z`,
    kg,
    origen: 'app' as const,
  });

  test('la tendencia, el último pesaje y el cambio en 7 y 30 días', () => {
    const p = pesoParaCoach([peso('a', '2026-10-01', 82), peso('b', '2026-11-20', 80), peso('c', '2026-11-25', 79.5)], '2026-11-26');
    expect(p?.ultimoPesaje).toBe('2026-11-25');
    expect(p?.tendenciaKg).toBeGreaterThan(79.5); // la tendencia va detrás del peso de un día
    expect(p?.tendenciaKg).toBeLessThan(82);
    expect(p?.cambio7DiasKg).toBeLessThan(0);
    expect(p?.cambio30DiasKg).toBeLessThanOrEqual(p!.cambio7DiasKg!);
    // con un decimal
    expect(Math.round(p!.tendenciaKg * 10)).toBeCloseTo(p!.tendenciaKg * 10, 6);
  });

  test('sin pesos de antes para comparar, no van los cambios', () => {
    expect(pesoParaCoach([peso('a', '2026-11-25', 79.5)], '2026-11-26')).toEqual({
      tendenciaKg: 79.5,
      ultimoPesaje: '2026-11-25',
    });
  });

  test('sin pesos, o solo de días futuros, no va nada', () => {
    expect(pesoParaCoach([], '2026-11-26')).toBeUndefined();
    expect(pesoParaCoach([peso('a', '2026-11-27', 79)], '2026-11-26')).toBeUndefined();
  });

  test('en el contexto solo si hay pesos (y el consejo del día no los pasa)', () => {
    expect(armarContexto(datos).peso).toBeDefined();
    expect(armarContexto({ ...datos, pesos: undefined })).not.toHaveProperty('peso');
    expect(armarContexto({ ...datos, pesos: [] })).not.toHaveProperty('peso');
  });
});

describe('semana y meta adaptativa (solo el chat)', () => {
  test('la semana: sin lo que no hay (null), con la anterior si hay', () => {
    const c = armarContexto(datos);
    expect(c.semana?.actual).toEqual({
      desde: '2026-11-16',
      hasta: '2026-11-22',
      diasConComidas: 6,
      kcalPromedio: 1950,
      proteinaPromedio: 121,
      entrenos: 3,
      pasosPromedio: 7450,
      aguaPromedioMl: 2100,
      cambioPesoKg: -0.3,
    });
    expect(c.semana?.anterior).not.toHaveProperty('aguaPromedioMl');
    expect(c.semana?.anterior).not.toHaveProperty('cambioPesoKg');
    const sinAnterior = armarContexto({ ...datos, semana: { actual: datos.semana!.actual, anterior: null } });
    expect(sinAnterior.semana).not.toHaveProperty('anterior');
  });

  test('la meta adaptativa: el estado y, si hay propuesta, los números', () => {
    expect(armarContexto(datos).metaAdaptativa).toEqual({
      estado: 'propuesta',
      gastoEstimado: 2200,
      metaActual: 1800,
      metaPropuesta: 1850,
    });
    expect(metaParaCoach({ tipo: 'faltanDatos', faltan: ['3 pesajes más'] })).toEqual({ estado: 'faltanDatos' });
  });

  test('sin semana ni meta (el consejo del día, o apagada), no van', () => {
    const c = armarContexto({ ...datos, semana: null, metaAdaptativa: undefined });
    expect(c).not.toHaveProperty('semana');
    expect(c).not.toHaveProperty('metaAdaptativa');
  });
});
