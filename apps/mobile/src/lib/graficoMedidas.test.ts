import { desdeDelRango, escalaGrafico } from './graficoPeso';
import { cambioCintura, escalaMedida, puntosEntre, puntosMedida, textoCambioCm } from './graficoMedidas';
import type { MedicionCuerpo } from './grasaCorporal';
import { tendenciaPeso } from './peso';

const medicion = (dia: string, cinturaCm: number, porcentaje: number, margen = 2.8): MedicionCuerpo => ({
  id: dia,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  sexo: 'hombre',
  alturaCm: 180,
  cuelloCm: 38,
  cinturaCm,
  porcentaje,
  margen,
});

const hoy = '2026-12-04';
const mediciones = [
  medicion('2026-09-01', 90, 20.1),
  medicion('2026-11-10', 88.5, 19.4),
  medicion('2026-12-01', 87, 18.6),
];

test('las series: la cintura medida (sin margen) y la grasa estimada con su margen', () => {
  expect(puntosMedida(mediciones, 'cintura')[0]).toEqual({ dia: '2026-09-01', valor: 90, margen: 0 });
  expect(puntosMedida(mediciones, 'grasa')[2]).toEqual({ dia: '2026-12-01', valor: 18.6, margen: 2.8 });
});

test('mismo borde izquierdo que el peso; en "Todo", desde lo primero de los dos', () => {
  const pesos = tendenciaPeso([
    { id: 'p', dia: '2026-10-15', medido: '2026-10-15T08:00:00.000Z', kg: 80, origen: 'app' },
  ]);
  expect(desdeDelRango(pesos, '1m', hoy, mediciones[0].dia)).toBe('2026-11-04');
  expect(desdeDelRango(pesos, 'todo', hoy)).toBe('2026-10-15');
  expect(desdeDelRango(pesos, 'todo', hoy, mediciones[0].dia)).toBe('2026-09-01');
  expect(desdeDelRango([], 'todo', hoy, mediciones[0].dia)).toBe('2026-09-01');
  // el gráfico del peso arranca en el mismo día que las medidas
  expect(escalaGrafico(pesos, 'todo', hoy, mediciones[0].dia)?.desde).toBe('2026-09-01');
});

test('sólo entran las mediciones del rango', () => {
  expect(puntosEntre(puntosMedida(mediciones, 'cintura'), '2026-11-04', hoy).map((p) => p.dia)).toEqual([
    '2026-11-10',
    '2026-12-01',
  ]);
});

test('escala: entra el rango probable entero de la grasa, y como mínimo 4 de alto', () => {
  const grasa = escalaMedida(puntosMedida(mediciones, 'grasa'), 'grasa', '2026-09-01', hoy)!;
  expect(grasa.minKg).toBeLessThanOrEqual(18.6 - 2.8);
  expect(grasa.maxKg).toBeGreaterThanOrEqual(20.1 + 2.8);
  const una = escalaMedida(puntosMedida([medicion('2026-12-01', 87, 18)], 'cintura'), 'cintura', '2026-11-04', hoy)!;
  expect(una.maxKg - una.minKg).toBeGreaterThanOrEqual(4);
  expect(una.minKg).toBeLessThanOrEqual(87);
  expect(una.maxKg).toBeGreaterThanOrEqual(87);
  expect(escalaMedida(puntosMedida(mediciones, 'cintura'), 'cintura', '2026-12-02', hoy)).toBeNull();
});

test('cambio de la cintura entre la primera y la última del rango, sin juicio', () => {
  expect(cambioCintura(mediciones, '2026-09-01', hoy)).toBe(-3);
  expect(cambioCintura(mediciones, '2026-11-04', hoy)).toBe(-1.5);
  expect(cambioCintura(mediciones, '2026-11-20', hoy)).toBeNull();
  expect(textoCambioCm(-3)).toBe('−3,0 cm');
  expect(textoCambioCm(0.5)).toBe('+0,5 cm');
  expect(textoCambioCm(0.02)).toBe('sin cambios');
});
