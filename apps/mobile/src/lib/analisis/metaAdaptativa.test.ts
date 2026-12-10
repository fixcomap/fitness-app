import { ALIMENTOS_CASEROS, type Alimento } from '../comida/alimentos';
import { restarDias, type RegistroComida } from '../comida/diario';
import type { PerfilUsuario } from '../perfil';
import type { RegistroPeso } from '../peso';
import { estimarMeta, pisoSeguro, textoPropuesta, type DatosMeta } from './metaAdaptativa';

// 100 g = 100 kcal: los gramos son las kcal.
const alimento: Alimento = { ...ALIMENTOS_CASEROS[0], id: 'propio:test', kcal: 100, proteinas: 10, carbos: 10, grasas: 2, porciones: [] };
const perfil: PerfilUsuario = {
  nombre: 'Juan',
  sexo: 'hombre',
  edad: 30,
  alturaCm: 180,
  pesoKg: 80,
  objetivoPeso: 'bajar',
  objetivo: 'hipertrofia',
  diasEntrenoPorSemana: 3,
  nivel: null,
  lugar: null,
  kcalPersonalizadas: null,
  esPremium: false,
};
const HOY = '2026-12-07';
let n = 0;
// Los `dias` días antes de hoy (hasta ayer), con `kcal` cada uno; `saltear`: cada cuántos días no se carga.
function comidas(dias: number, kcal: number, saltear = 0): RegistroComida[] {
  return Array.from({ length: dias }, (_, i) => restarDias(HOY, i + 1))
    .filter((_, i) => !saltear || i % saltear !== 0)
    .map((dia) => ({ id: `c${n++}`, dia, comida: 'almuerzo', alimento, cantidad: { modo: 'gramos', gramos: kcal }, creado: `${dia}T15:00:00.000Z` }));
}
const pesos = (kgs: readonly [number, number][]): RegistroPeso[] =>
  kgs.map(([diasAtras, kg]) => {
    const dia = restarDias(HOY, diasAtras);
    return { id: `p${n++}`, dia, medido: `${dia}T08:00:00.000Z`, kg, origen: 'app' };
  });
const estables = pesos([[27, 80], [20, 80], [13, 80], [6, 80], [1, 80]]);
const datos = (extra: Partial<DatosMeta>): DatosMeta => ({
  hoy: HOY,
  perfil,
  metaActual: 2000,
  diario: comidas(28, 2400),
  pesos: estables,
  sesiones: [],
  totalDelDia: () => ({ pasos: 0, minutos: 0 }),
  ...extra,
});

test('el piso: el mayor entre el basal y 1.500 (hombres) o 1.200 (mujeres)', () => {
  expect(pisoSeguro(perfil)).toBe(1780); // basal 1.780
  expect(pisoSeguro({ ...perfil, sexo: 'mujer', pesoKg: 50, alturaCm: 160 })).toBe(1200); // basal 1.189
});

test('sin datos suficientes, dice qué falta', () => {
  const r = estimarMeta(datos({ diario: comidas(5, 2400), pesos: pesos([[3, 80]]) }));
  expect(r).toEqual({
    tipo: 'faltanDatos',
    faltan: ['9 días más de datos', 'comidas cargadas en 5 días más', '3 pesajes más'],
  });
});

test('con el peso quieto, el gasto es lo que comió; bajar propone −400, pero a lo sumo 150 por semana', () => {
  const r = estimarMeta(datos({ metaActual: 1800 }));
  expect(r.tipo).toBe('propuesta');
  if (r.tipo !== 'propuesta') return;
  expect(r.estimacion).toMatchObject({ dias: 28, kcalPromedio: 2400, cambioKg: 0, gasto: 2400 });
  expect(r.metaNueva).toBe(1950); // lo ideal serían 2.000: sube 150
  expect(r.texto).toBe(
    'Comiste en promedio 2.400 kcal y tu tendencia casi no se movió en 28 días, así que tu gasto real ronda las 2.400 kcal.',
  );
});

test('mantener con el peso quieto: seguir igual', () => {
  const r = estimarMeta(datos({ perfil: { ...perfil, objetivoPeso: 'mantener' }, metaActual: 2400 }));
  expect(r).toMatchObject({ tipo: 'propuesta', metaNueva: 2400 });
  expect(textoPropuesta(2400, 2400)).toBe('Seguir con 2.400 kcal');
});

test('si la tendencia bajó, el gasto es mayor que lo que comió', () => {
  const bajando = pesos([[27, 82], [20, 81.5], [13, 81], [6, 80.5], [1, 80]]);
  const r = estimarMeta(datos({ pesos: bajando, metaActual: 2000 }));
  expect(r.tipo).toBe('propuesta');
  if (r.tipo !== 'propuesta') return;
  expect(r.estimacion.cambioKg).toBeLessThan(0);
  expect(r.estimacion.gasto).toBeGreaterThan(2400);
  expect(r.texto).toMatch(/tu tendencia bajó .* kg en 28 días/);
});

test('la actividad que la app suma aparte no entra en la meta', () => {
  const r = estimarMeta(datos({ perfil: { ...perfil, objetivoPeso: 'mantener' }, metaActual: 2400, totalDelDia: () => ({ pasos: 10000, minutos: 0 }) }));
  if (r.tipo !== 'propuesta') throw new Error(r.tipo);
  expect(r.estimacion.actividadPromedio).toBeGreaterThan(0);
  expect(r.metaNueva).toBe(2400 - 150); // gasto − actividad sería menos: baja lo máximo
});

test('nunca por debajo del piso', () => {
  const mujer = { ...perfil, sexo: 'mujer' as const, pesoKg: 50, alturaCm: 160 };
  const r = estimarMeta(datos({ perfil: mujer, metaActual: 1250, diario: comidas(28, 1300) }));
  expect(r).toMatchObject({ tipo: 'propuesta', metaNueva: 1200 });
});

test('si lo cargado es muy poco, no propone bajar: puede que falten comidas', () => {
  const r = estimarMeta(datos({ diario: comidas(28, 1500) })); // por debajo del basal
  expect(r.tipo).toBe('faltanComidas');
  const salteados = estimarMeta(datos({ diario: comidas(28, 2000, 4) })); // 1 de cada 4 días sin cargar
  expect(salteados.tipo).toBe('faltanComidas');
  if (salteados.tipo === 'faltanComidas') expect(salteados.texto).not.toMatch(/deberías|tenés que/i);
});

test('el texto de la propuesta', () => {
  expect(textoPropuesta(2000, 2150)).toBe('Subir a 2.150 kcal (+150)');
  expect(textoPropuesta(2000, 1850)).toBe('Bajar a 1.850 kcal (−150)');
});
