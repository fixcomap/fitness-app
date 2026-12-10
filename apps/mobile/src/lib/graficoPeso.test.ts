import {
  escalaGrafico,
  fechaCorta,
  lineaTendencia,
  posicionEn,
  puntosDelRango,
  restarDiasA,
} from './graficoPeso';
import { tendenciaPeso, type RegistroPeso } from './peso';

const registro = (dia: string, kg: number): RegistroPeso => ({
  id: dia,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  kg,
  origen: 'app',
});
const HOY = '2026-12-03';
// Un peso cada 10 días durante 120 días, de 85 a 80 kg.
const puntos = tendenciaPeso(
  Array.from({ length: 13 }, (_, i) => registro(restarDiasA(HOY, 120 - i * 10), 85 - (i * 5) / 12)),
);

describe('rangos', () => {
  test('1 mes, 3 meses y todo', () => {
    expect(puntosDelRango(puntos, '1m', HOY).map((p) => p.dia)).toEqual([
      restarDiasA(HOY, 30),
      restarDiasA(HOY, 20),
      restarDiasA(HOY, 10),
      HOY,
    ]);
    expect(puntosDelRango(puntos, '3m', HOY)).toHaveLength(10);
    expect(puntosDelRango(puntos, 'todo', HOY)).toHaveLength(13);
  });

  test('la tendencia arranca en el borde izquierdo y sigue hasta hoy', () => {
    const linea = lineaTendencia(puntos, '3m', HOY);
    expect(linea[0].dia).toBe(restarDiasA(HOY, 91));
    expect(linea[linea.length - 1].dia).toBe(HOY);
    // sin pesos hasta hoy: la última tendencia se estira
    const viejos = tendenciaPeso([registro('2026-11-20', 80), registro('2026-11-25', 79)]);
    const estirada = lineaTendencia(viejos, '1m', HOY);
    expect(estirada[estirada.length - 1]).toEqual({ dia: HOY, kg: viejos[1].tendencia });
  });
});

describe('escala', () => {
  test('desde el borde del rango hasta hoy, con marcas redondas que cubren todo', () => {
    const e = escalaGrafico(puntos, 'todo', HOY)!;
    expect(e.desde).toBe(restarDiasA(HOY, 120));
    expect(e.hasta).toBe(HOY);
    expect(e.minKg).toBeLessThanOrEqual(80);
    expect(e.maxKg).toBeGreaterThanOrEqual(85);
    expect(e.marcas[0]).toBe(e.minKg);
    expect(e.marcas[e.marcas.length - 1]).toBe(e.maxKg);
    expect(e.marcas.length).toBeGreaterThanOrEqual(3);
    expect(e.marcas.length).toBeLessThanOrEqual(7);
  });

  test('un solo peso: una semana de ancho y 2 kg de alto, centrado', () => {
    const e = escalaGrafico(tendenciaPeso([registro(HOY, 80.3)]), 'todo', HOY)!;
    expect(e.desde).toBe(restarDiasA(HOY, 7));
    expect(e.minKg).toBeLessThanOrEqual(79.3);
    expect(e.maxKg).toBeGreaterThanOrEqual(81.3);
    expect(e.maxKg - e.minKg).toBeLessThanOrEqual(3);
  });

  test('sin pesos en el rango: no hay gráfico', () => {
    expect(escalaGrafico([], 'todo', HOY)).toBeNull();
    expect(escalaGrafico(tendenciaPeso([registro('2026-06-01', 80)]), '1m', HOY)).toBeNull();
  });

  test('posiciones: el primer día a la izquierda, hoy a la derecha, más kg más arriba', () => {
    const e = { desde: '2026-11-23', hasta: HOY, minKg: 78, maxKg: 82, marcas: [78, 80, 82] };
    expect(posicionEn(e, 200, 100, '2026-11-23', 78)).toEqual({ x: 0, y: 100 });
    expect(posicionEn(e, 200, 100, HOY, 82)).toEqual({ x: 200, y: 0 });
    expect(posicionEn(e, 200, 100, '2026-11-28', 80)).toEqual({ x: 100, y: 50 });
  });

  test('fechas cortas para el eje', () => {
    expect(fechaCorta('2026-12-03')).toBe('3 dic');
    expect(fechaCorta('2027-01-15')).toBe('15 ene');
  });
});
