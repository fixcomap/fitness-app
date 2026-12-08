import sinTaccJson from '../../data/sinTacc.json';
import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import { ALIMENTOS_COMUNES } from './comunes';
import filasOff from '../../data/offArgentina.json';
import { AVISO_SIN_TACC, esSinTacc, filtrarSinTacc, TEXTO_SIN_TACC } from './sinTacc';
import type { FilaBuscador } from './openFoodFacts';

const CODIGOS: string[] = sinTaccJson.codigos;
const envasado = (codigo: string | null): Alimento => ({
  id: `off:${codigo}`,
  nombre: 'Producto',
  origen: 'envasado',
  marca: null,
  codigo,
  imagen: null,
  kcal: 100,
  proteinas: 1,
  carbos: 20,
  grasas: 1,
  porciones: [],
  fuente: 'x',
});

test('la lista: códigos de barras únicos, ordenados, todos de la base de Argentina o de los comunes', () => {
  expect(CODIGOS.length).toBeGreaterThan(0);
  expect([...CODIGOS].sort()).toEqual(CODIGOS);
  expect(new Set(CODIGOS).size).toBe(CODIGOS.length);
  const enLaApp = new Set([...ALIMENTOS_COMUNES.map((a) => a.codigo), ...(filasOff as unknown as [string][]).map((f) => f[0])]);
  expect(CODIGOS.filter((c) => !enLaApp.has(c))).toEqual([]);
});

test('esSinTacc: solo envasados con el código en la lista', () => {
  expect(esSinTacc(envasado(CODIGOS[0]))).toBe(true);
  expect(esSinTacc(envasado('0000000000000'))).toBe(false);
  expect(esSinTacc(envasado(null))).toBe(false);
  // Un propio con el mismo código no: los valores y el producto los cargó el usuario.
  expect(esSinTacc({ ...envasado(CODIGOS[0]), origen: 'propio' })).toBe(false);
  expect(ALIMENTOS_CASEROS.some(esSinTacc)).toBe(false);
});

test('filtrarSinTacc: deja solo los Sin TACC, y un título solo si tiene alguno debajo', () => {
  const si = envasado(CODIGOS[0]);
  const no = envasado('0000000000000');
  const filas: FilaBuscador[] = [
    { tipo: 'alimento', alimento: no },
    { tipo: 'titulo', texto: 'Más resultados (Open Food Facts)' },
    { tipo: 'alimento', alimento: si },
    { tipo: 'sin-datos', producto: { codigo: '1', nombre: 'x', marca: null, imagen: null } },
  ];
  expect(filtrarSinTacc(filas)).toEqual([filas[1], filas[2]]);
  expect(filtrarSinTacc([filas[0], filas[1], filas[3]])).toEqual([]);
});

test('la aclaración dice de dónde sale el dato y pide confirmar el logo; nunca "apto celíacos"', () => {
  expect(AVISO_SIN_TACC).toBe('Según los datos de Open Food Facts. Confirmá el logo Sin TACC en el envase.');
  for (const texto of [AVISO_SIN_TACC, TEXTO_SIN_TACC]) expect(texto).not.toMatch(/apto|cel[ií]ac/i);
});
