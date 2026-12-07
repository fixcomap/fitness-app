import { restarDias } from '../comida/diario';
import { evolucionFuerza, fuerzaConPesoEstable, mejorUnoRM, mejorasDeLaSemana, unoRM } from './fuerza';
import type { SerieHecha, SesionGuardada } from './tipos';

const serie = (kg: number | null, reps: number): SerieHecha => ({ kg, reps, repsObjetivo: reps });
let n = 0;
const sesion = (dia: string, ejercicios: Record<string, SerieHecha[]>): SesionGuardada => {
  const [a, m, d] = dia.split('-').map(Number);
  return {
    id: `s${n++}`,
    nombre: 'Full body',
    inicio: new Date(a, m - 1, d, 19).toISOString(),
    fin: new Date(a, m - 1, d, 20).toISOString(),
    ejercicios: Object.entries(ejercicios).map(([ejercicioId, series]) => ({
      ejercicioId,
      rango: { min: 6, max: 10 },
      series,
      seriesTotales: series.length,
    })),
    kcal: 300,
  };
};

test('Epley: 100 kg × 10 son unos 133 kg; una repetición es el peso', () => {
  expect(unoRM(100, 10)).toBeCloseTo(133.33, 2);
  expect(unoRM(100, 1)).toBe(100);
  expect(unoRM(60, 5)).toBe(70);
});

test('el mejor de unas series, sin las de peso corporal ni las de más de 12 repeticiones', () => {
  expect(mejorUnoRM([serie(60, 10), serie(70, 5), serie(80, 15)])).toBe(81.7); // 70 × (1 + 5/30)
  expect(mejorUnoRM([serie(null, 12), serie(20, 20)])).toBeNull();
});

test('la evolución de un ejercicio, un punto por día', () => {
  const historial = [
    sesion('2026-11-02', { banca: [serie(60, 8)] }),
    sesion('2026-11-09', { banca: [serie(62.5, 8)], sentadilla: [serie(80, 5)] }),
    sesion('2026-11-09', { banca: [serie(65, 6)] }), // dos sesiones el mismo día: la mejor
  ];
  expect(evolucionFuerza(historial, 'banca')).toEqual([
    { dia: '2026-11-02', valor: 76 },
    { dia: '2026-11-09', valor: 79.2 },
  ]);
  expect(evolucionFuerza(historial, 'remo')).toEqual([]);
});

test('los que más mejoraron en la semana contra las 4 anteriores', () => {
  const historial = [
    sesion('2026-11-05', { banca: [serie(60, 8)], sentadilla: [serie(100, 5)], remo: [serie(50, 10)] }),
    sesion('2026-11-24', { banca: [serie(66, 8)], sentadilla: [serie(102, 5)], remo: [serie(45, 10)] }),
    sesion('2026-11-26', { peso: [serie(100, 3)] }), // sin nada antes: no entra
  ];
  const m = mejorasDeLaSemana(historial, '2026-11-23', '2026-11-29', restarDias);
  expect(m.map((x) => [x.ejercicioId, x.porcentaje])).toEqual([
    ['banca', 10],
    ['sentadilla', 2],
  ]);
});

test('fuerza arriba con el peso bajando o estable: se destaca; si el peso sube, o no hay dato, no', () => {
  const mejoras = [{ ejercicioId: 'banca', antes: 76, ahora: 83.6, porcentaje: 10 }];
  expect(fuerzaConPesoEstable(mejoras, -0.4)).toMatch(/mientras tu peso bajaba/);
  expect(fuerzaConPesoEstable(mejoras, 0)).toMatch(/peso estable/);
  expect(fuerzaConPesoEstable(mejoras, 0.5)).toBeNull();
  expect(fuerzaConPesoEstable(mejoras, null)).toBeNull();
  expect(fuerzaConPesoEstable([], -0.4)).toBeNull();
});
