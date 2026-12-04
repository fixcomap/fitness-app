import { ALIMENTOS_CASEROS, type Alimento } from '../comida/alimentos';
import type { RegistroComida } from '../comida/diario';
import type { SesionGuardada } from '../entreno/tipos';
import {
  diasDeSemana,
  esLunes,
  lineasResumen,
  lunesSemanaPasada,
  mensajeResumenCoach,
  resumirSemana,
  semanaConDatos,
  textoRangoSemana,
  type DatosSemana,
} from './semana';

// 100 g = 100 kcal y 10 g de proteína: las cuentas quedan redondas.
const alimento: Alimento = {
  ...ALIMENTOS_CASEROS[0],
  id: 'propio:test',
  kcal: 100,
  proteinas: 10,
  carbos: 10,
  grasas: 2,
  porciones: [],
};
let n = 0;
const comida = (dia: string, gramos: number): RegistroComida => ({
  id: `c${n++}`,
  dia,
  comida: 'almuerzo',
  alimento,
  cantidad: { modo: 'gramos', gramos },
  creado: `${dia}T15:00:00.000Z`,
});
const sesion = (dia: string): SesionGuardada => {
  const [a, m, d] = dia.split('-').map(Number);
  return {
    id: `s${n++}`,
    nombre: 'Full body',
    inicio: new Date(a, m - 1, d, 19).toISOString(),
    fin: new Date(a, m - 1, d, 20).toISOString(),
    ejercicios: [],
    kcal: 300,
  };
};
const peso = (dia: string, kg: number) => ({ id: `p${n++}`, dia, medido: `${dia}T08:00:00.000Z`, kg, origen: 'app' as const });

// Semana del lunes 23 al domingo 29 de noviembre de 2026; la anterior, del 16 al 22.
const datos: DatosSemana = {
  diario: [
    comida('2026-11-23', 2000),
    comida('2026-11-24', 1800),
    comida('2026-11-24', 200), // dos registros el mismo día: 2000 en total
    comida('2026-11-26', 1600),
    comida('2026-11-17', 2200),
  ],
  sesiones: [sesion('2026-11-23'), sesion('2026-11-25'), sesion('2026-11-18')],
  totalDelDia: (dia) => ({ pasos: dia >= '2026-11-23' ? 7000 : 5000, minutos: 0 }),
  tomas: [
    { id: 'a', dia: '2026-11-23', ml: 2000, creado: '2026-11-23T10:00:00.000Z', origen: 'app' },
    { id: 'b', dia: '2026-11-24', ml: 1500, creado: '2026-11-24T10:00:00.000Z', origen: 'app' },
  ],
  pesos: [peso('2026-11-01', 80), peso('2026-11-20', 80), peso('2026-11-28', 79)],
};

test('la semana: de lunes a domingo, y la última terminada', () => {
  expect(diasDeSemana('2026-11-23')).toEqual([
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
  ]);
  expect(lunesSemanaPasada(new Date(2026, 10, 30, 9))).toBe('2026-11-23'); // lunes 30
  expect(lunesSemanaPasada(new Date(2026, 11, 6, 22))).toBe('2026-11-23'); // domingo 6 de diciembre
  expect(esLunes(new Date(2026, 10, 30))).toBe(true);
  expect(esLunes(new Date(2026, 11, 1))).toBe(false);
});

test('promedios de la semana', () => {
  const r = resumirSemana('2026-11-23', datos);
  expect(r).toMatchObject({
    desde: '2026-11-23',
    hasta: '2026-11-29',
    diasConComidas: 3,
    kcalPromedio: 1867, // (2000 + 2000 + 1600) / 3, solo los días con comidas
    proteinaPromedio: 187,
    entrenos: 2,
    pasosPromedio: 7000,
    aguaPromedioMl: 1750, // de los días con agua anotada
  });
  expect(r.cambioPesoKg).toBeLessThan(0);
  expect(r.tendenciaKg).toBeGreaterThan(79);
});

test('sin agua registrada ni pesos (apagado), esas líneas no van', () => {
  const r = resumirSemana('2026-11-23', { ...datos, tomas: null, pesos: null });
  expect(r.aguaPromedioMl).toBeNull();
  expect(r.cambioPesoKg).toBeNull();
  const claves = lineasResumen(r, null).map((l) => l.clave);
  expect(claves).not.toContain('agua');
  expect(claves).not.toContain('peso');
});

test('una semana vacía no tiene datos para mostrar', () => {
  const vacia = resumirSemana('2026-10-05', { ...datos, totalDelDia: () => ({ pasos: 0, minutos: 0 }) });
  expect(vacia.kcalPromedio).toBeNull();
  expect(semanaConDatos(vacia)).toBe(false);
  expect(semanaConDatos(resumirSemana('2026-11-23', datos))).toBe(true);
});

describe('comparada con la anterior', () => {
  const actual = resumirSemana('2026-11-23', datos);
  const anterior = resumirSemana('2026-11-16', datos);
  const lineas = lineasResumen(actual, anterior);
  const linea = (clave: string) => lineas.find((l) => l.clave === clave)!;

  test('las diferencias, sin juicio', () => {
    expect(linea('kcal')).toMatchObject({ valor: '1.867', comparacion: '−333 vs. la anterior' });
    expect(linea('entrenos')).toMatchObject({ valor: '2', comparacion: '+1 vs. la anterior' });
    expect(linea('pasos')).toMatchObject({ valor: '7.000', comparacion: '+2.000 vs. la anterior' });
    expect(linea('comidas')).toMatchObject({ valor: '3 de 7', comparacion: '+2 vs. la anterior' });
    expect(linea('agua').comparacion).toBeNull(); // la anterior no tiene agua
    for (const l of lineas) expect(`${l.valor} ${l.comparacion ?? ''}`).not.toMatch(/mal|bien|pasaste|cuidado/i);
  });

  test('si casi no cambió, "igual que la anterior"', () => {
    expect(lineasResumen(actual, actual).find((l) => l.clave === 'pasos')!.comparacion).toBe('igual que la anterior');
  });

  test('el mensaje para el coach', () => {
    const m = mensajeResumenCoach(actual, anterior);
    expect(m.startsWith('Mi semana (del 23 al 29 nov):\n- Kcal por día: 1.867 (−333 vs. la anterior)')).toBe(true);
    expect(m.endsWith('¿Me la comentás?')).toBe(true);
  });
});

test('el rango de fechas', () => {
  expect(textoRangoSemana('2026-11-23', '2026-11-29')).toBe('Del 23 al 29 nov');
  expect(textoRangoSemana('2026-11-30', '2026-12-06')).toBe('Del 30 nov al 6 dic');
});
