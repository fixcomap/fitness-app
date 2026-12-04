import { ALIMENTOS_CASEROS, type Alimento } from '../comida/alimentos';
import { restarDias, type RegistroComida } from '../comida/diario';
import type { SesionGuardada } from '../entreno/tipos';
import { cruzarEntrenoYProteina } from './entrenoComida';

const HASTA = '2026-11-29';
// 100 g = 100 kcal y 10 g de proteína.
const alimento: Alimento = { ...ALIMENTOS_CASEROS[0], id: 'propio:test', kcal: 100, proteinas: 10, carbos: 10, grasas: 2, porciones: [] };
let n = 0;
const comida = (diasAtras: number, proteinas: number): RegistroComida => {
  const dia = restarDias(HASTA, diasAtras);
  return { id: `c${n++}`, dia, comida: 'almuerzo', alimento, cantidad: { modo: 'gramos', gramos: proteinas * 10 }, creado: `${dia}T15:00:00.000Z` };
};
const sesion = (diasAtras: number): SesionGuardada => {
  const [a, m, d] = restarDias(HASTA, diasAtras).split('-').map(Number);
  return { id: `s${n++}`, nombre: 'Full body', inicio: new Date(a, m - 1, d, 19).toISOString(), fin: new Date(a, m - 1, d, 20).toISOString(), ejercicios: [], kcal: 300 };
};
const sinAlimentos = { favoritos: [], recientes: [] };

test('si los días de entreno tienen bastante menos proteína: los promedios, el texto y ideas', () => {
  // entrena los días 1, 3 y 5 atrás (90 g); los otros días 130 g
  const diario = [comida(1, 90), comida(3, 90), comida(5, 90), comida(0, 130), comida(2, 130), comida(4, 130)];
  const c = cruzarEntrenoYProteina(HASTA, diario, [sesion(1), sesion(3), sesion(5)], sinAlimentos)!;
  expect(c).toMatchObject({ conEntreno: 90, sinEntreno: 130 });
  expect(c.texto).toMatch(/unos 90 g de proteína, 40 g menos que los días sin entreno/);
  expect(c.ideas.length).toBeGreaterThan(0); // de los caseros
  expect(c.ideas[0]).toMatch(/\(.+, \d+ g\)$/);
  expect(c.texto).not.toMatch(/mal|deberías|te falt/i);
});

test('primero lo que ya come', () => {
  const yogur: Alimento = { ...alimento, id: 'propio:yogur', nombre: 'Yogur proteico', kcal: 70, proteinas: 10, carbos: 4, grasas: 1, porciones: [{ nombre: 'pote', plural: 'potes', gramos: 170, estimada: false }] };
  const diario = [comida(1, 90), comida(3, 90), comida(0, 130), comida(2, 130)];
  const c = cruzarEntrenoYProteina(HASTA, diario, [sesion(1), sesion(3)], { favoritos: [yogur], recientes: [] })!;
  expect(c.ideas[0]).toBe('Yogur proteico (1 pote, 17 g)');
});

test('si la diferencia es chica, o hay pocos días de algún lado, nada', () => {
  const parecido = [comida(1, 120), comida(3, 120), comida(0, 130), comida(2, 130)];
  expect(cruzarEntrenoYProteina(HASTA, parecido, [sesion(1), sesion(3)], sinAlimentos)).toBeNull();
  const pocos = [comida(1, 60), comida(0, 130), comida(2, 130)];
  expect(cruzarEntrenoYProteina(HASTA, pocos, [sesion(1)], sinAlimentos)).toBeNull();
});
