import {
  diaElegible,
  diasConComidas,
  grillaMes,
  mesDe,
  nombreMes,
  primerDiaElegible,
  puedeIrAMes,
  sumarMeses,
} from './calendario';
import { nuevoRegistro, type RegistroComida } from './diario';
import type { Alimento } from './alimentos';

test('nombre del mes', () => {
  expect(nombreMes('2026-11')).toBe('Noviembre 2026');
  expect(nombreMes('2027-01')).toBe('Enero 2027');
  expect(mesDe('2026-11-30')).toBe('2026-11');
});

test('sumar meses cruza años', () => {
  expect(sumarMeses('2026-11', 1)).toBe('2026-12');
  expect(sumarMeses('2026-12', 1)).toBe('2027-01');
  expect(sumarMeses('2026-01', -1)).toBe('2025-12');
  expect(sumarMeses('2026-03', -14)).toBe('2025-01');
});

describe('grillaMes', () => {
  test('noviembre 2026: empieza en domingo, de lunes a domingo', () => {
    const semanas = grillaMes('2026-11');
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(semanas[1][0]).toBe('2026-11-02'); // lunes
    expect(semanas.at(-1)).toEqual(['2026-11-30', null, null, null, null, null, null]);
    expect(semanas.flat().filter(Boolean)).toHaveLength(30);
  });

  test('febrero 2027 (28 días, empieza en lunes): 4 semanas justas', () => {
    const semanas = grillaMes('2027-02');
    expect(semanas).toHaveLength(4);
    expect(semanas[0][0]).toBe('2027-02-01');
    expect(semanas[3][6]).toBe('2027-02-28');
  });

  test('bisiesto', () => {
    expect(grillaMes('2028-02').flat().filter(Boolean).at(-1)).toBe('2028-02-29');
  });
});

describe('qué se puede elegir', () => {
  const hoy = '2026-11-30';

  test('ni futuros ni más viejos que los 120 días guardados', () => {
    expect(primerDiaElegible(hoy)).toBe('2026-08-03');
    expect(diaElegible(hoy, hoy)).toBe(true);
    expect(diaElegible('2026-12-01', hoy)).toBe(false);
    expect(diaElegible('2026-08-03', hoy)).toBe(true);
    expect(diaElegible('2026-08-02', hoy)).toBe(false);
  });

  test('los meses a los que se puede ir', () => {
    expect(puedeIrAMes('2026-11', hoy)).toBe(true);
    expect(puedeIrAMes('2026-12', hoy)).toBe(false);
    expect(puedeIrAMes('2026-08', hoy)).toBe(true);
    expect(puedeIrAMes('2026-07', hoy)).toBe(false);
    // con otro primer día (el peso deja ir más atrás)
    expect(diaElegible('2025-01-10', hoy, '2025-01-01')).toBe(true);
    expect(diaElegible('2024-12-31', hoy, '2025-01-01')).toBe(false);
    expect(diaElegible('2026-12-31', hoy, '2025-01-01')).toBe(false);
    expect(puedeIrAMes('2025-01', hoy, '2025-01-01')).toBe(true);
    expect(puedeIrAMes('2024-12', hoy, '2025-01-01')).toBe(false);
  });
});

test('días con comidas', () => {
  const pan = { id: 'casera:pan', nombre: 'Pan', origen: 'casera', porciones: [] } as unknown as Alimento;
  const registro = (dia: string, id: string): RegistroComida =>
    nuevoRegistro(dia, 'desayuno', pan, { modo: 'gramos', gramos: 50 }, new Date(2026, 10, 30), id);
  expect([...diasConComidas([registro('2026-11-29', 'a'), registro('2026-11-29', 'b'), registro('2026-11-27', 'c')])]).toEqual([
    '2026-11-29',
    '2026-11-27',
  ]);
});
