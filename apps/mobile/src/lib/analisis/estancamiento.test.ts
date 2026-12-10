import { restarDias } from '../comida/diario';
import { detectarEstancamiento } from './estancamiento';

const HASTA = '2026-11-29';
let n = 0;
const pesos = (kgs: readonly [number, number][]) =>
  kgs.map(([diasAtras, kg]) => {
    const dia = restarDias(HASTA, diasAtras);
    return { id: `p${n++}`, dia, medido: `${dia}T08:00:00.000Z`, kg, origen: 'app' as const };
  });
const quieto = pesos([[30, 80], [20, 80.1], [13, 79.9], [6, 80], [0, 80]]);

test('quiere bajar y la tendencia no se movió en 3 semanas: dos opciones, sin alarma', () => {
  const e = detectarEstancamiento(quieto, HASTA, 'bajar', 6500)!;
  expect(e.texto).toMatch(/parecida a la de hace 3 semanas/);
  expect(e.opciones).toEqual([
    'Comer unas 150 kcal menos por día (un pan o una cucharada de aceite menos).',
    'Sumar unos 2.000 pasos por día (ahora andás por 6.500).',
  ]);
  expect(`${e.texto} ${e.opciones.join(' ')}`).not.toMatch(/alarma|preocup|mal |fracas|deberías/i);
});

test('quiere subir: las opciones son para subir', () => {
  expect(detectarEstancamiento(quieto, HASTA, 'subir', 6500)!.opciones[0]).toMatch(/150 kcal más/);
});

test('mantener, o si la tendencia se movió, nada', () => {
  expect(detectarEstancamiento(quieto, HASTA, 'mantener', 6500)).toBeNull();
  const bajando = pesos([[30, 81.5], [20, 81], [13, 80.5], [6, 80], [0, 79.5]]);
  expect(detectarEstancamiento(bajando, HASTA, 'bajar', 6500)).toBeNull();
});

test('sin pesos suficientes (de antes y dentro de las 3 semanas), nada', () => {
  expect(detectarEstancamiento(pesos([[6, 80], [0, 80]]), HASTA, 'bajar', 0)).toBeNull();
  expect(detectarEstancamiento(pesos([[30, 80], [0, 80]]), HASTA, 'bajar', 0)).toBeNull();
  expect(detectarEstancamiento([], HASTA, 'bajar', 0)).toBeNull();
});
