import { restarDias } from '../comida/diario';
import type { MedicionCuerpo } from '../grasaCorporal';
import { detectarRecomposicion } from './recomposicion';

const HASTA = '2026-11-29';
let n = 0;
const medicion = (diasAtras: number, cinturaCm: number, porcentaje: number): MedicionCuerpo => {
  const dia = restarDias(HASTA, diasAtras);
  return {
    id: `m${n++}`,
    dia,
    medido: `${dia}T08:00:00.000Z`,
    sexo: 'hombre',
    alturaCm: 180,
    cuelloCm: 38,
    cinturaCm,
    porcentaje,
    margen: 3,
  } as MedicionCuerpo;
};
const pesos = (kgs: readonly [number, number][]) =>
  kgs.map(([diasAtras, kg]) => {
    const dia = restarDias(HASTA, diasAtras);
    return { id: `p${n++}`, dia, medido: `${dia}T08:00:00.000Z`, kg, origen: 'app' as const };
  });
const estable = pesos([[40, 80], [30, 80.2], [20, 79.9], [10, 80.1], [2, 80]]);

test('cintura y grasa abajo con el peso quieto: posible recomposición, aclarando que es estimación', () => {
  const r = detectarRecomposicion([medicion(35, 88, 20), medicion(3, 86, 18.5)], estable, HASTA)!;
  expect(r).toMatchObject({ cinturaCm: 2, grasa: 1.5 });
  expect(r.texto).toBe(
    'En las últimas 5 semanas tu cintura bajó 2,0 cm y tu grasa estimada bajó 1,5 puntos, mientras tu peso casi no cambió. ' +
      'Puede ser recomposición: perder grasa y ganar músculo a la vez, algo que la balanza sola no muestra. ' +
      'Es una estimación: las medidas y la grasa calculada tienen su margen.',
  );
});

test('sólo la cintura', () => {
  const r = detectarRecomposicion([medicion(30, 88, 20), medicion(2, 86.5, 19.8)], estable, HASTA)!;
  expect(r).toMatchObject({ cinturaCm: 1.5, grasa: null });
  expect(r.texto).not.toMatch(/grasa estimada bajó/);
});

test('si el peso cambió, si casi no bajaron, o sin datos suficientes: nada', () => {
  const bajando = pesos([[40, 83], [30, 82], [20, 81], [10, 80], [2, 79]]);
  expect(detectarRecomposicion([medicion(35, 88, 20), medicion(3, 86, 18.5)], bajando, HASTA)).toBeNull();
  expect(detectarRecomposicion([medicion(35, 88, 20), medicion(3, 87.6, 19.7)], estable, HASTA)).toBeNull();
  expect(detectarRecomposicion([medicion(10, 88, 20), medicion(3, 86, 18)], estable, HASTA)).toBeNull(); // muy juntas
  expect(detectarRecomposicion([medicion(3, 86, 18)], estable, HASTA)).toBeNull();
  expect(detectarRecomposicion([medicion(35, 88, 20), medicion(3, 86, 18.5)], [], HASTA)).toBeNull();
});
