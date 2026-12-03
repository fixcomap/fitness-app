import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import {
  agregarFavorito,
  alternarFavorito,
  esFavorito,
  etiquetaFavorito,
  favoritosVigentes,
  leerFavoritosGuardados,
  MAXIMO_FAVORITOS,
  pestanaInicial,
  pestanasBuscador,
  puedeSerFavorito,
} from './favoritos';

const base: Alimento = {
  id: 'x',
  nombre: 'Alimento',
  origen: 'casera',
  marca: null,
  codigo: null,
  imagen: null,
  kcal: 100,
  proteinas: 5,
  carbos: 10,
  grasas: 3,
  porciones: [],
  fuente: '',
};

const casera = ALIMENTOS_CASEROS[0];
const envasado: Alimento = { ...base, id: 'off:7790040613607', origen: 'envasado', codigo: '7790040613607' };
const propio: Alimento = { ...base, id: 'propio:a', origen: 'propio', codigo: '7791234567890' };
const manual: Alimento = { ...base, id: 'manual:a', origen: 'manual' };
const estimado: Alimento = { ...base, id: 'estimado:a', origen: 'estimado' };

test('caseros, envasados y propios pueden ser favoritos; lo manual y lo estimado, no', () => {
  expect([casera, envasado, propio].every(puedeSerFavorito)).toBe(true);
  expect(puedeSerFavorito(manual)).toBe(false);
  expect(puedeSerFavorito(estimado)).toBe(false);
});

describe('alternarFavorito', () => {
  test('lo agrega primero y lo saca si ya estaba', () => {
    const uno = alternarFavorito([], casera);
    const dos = alternarFavorito(uno, envasado);
    expect(dos.map((a) => a.id)).toEqual([envasado.id, casera.id]);
    expect(esFavorito(dos, casera.id)).toBe(true);
    expect(alternarFavorito(dos, casera).map((a) => a.id)).toEqual([envasado.id]);
  });

  test('lo manual no se agrega', () => {
    expect(alternarFavorito([casera], manual)).toEqual([casera]);
  });

  test('hasta el máximo', () => {
    const muchos = Array.from({ length: MAXIMO_FAVORITOS }, (_, i) => ({ ...envasado, id: `off:${i}` }));
    const r = alternarFavorito(muchos, propio);
    expect(r).toHaveLength(MAXIMO_FAVORITOS);
    expect(r[0]).toBe(propio);
  });
});

test('agregarFavorito no lo saca si ya estaba, ni agrega lo manual', () => {
  expect(agregarFavorito([], propio)).toEqual([propio]);
  expect(agregarFavorito([casera, propio], propio)).toEqual([casera, propio]);
  expect(agregarFavorito([casera], manual)).toEqual([casera]);
});

describe('favoritosVigentes', () => {
  test('los caseros con los valores de la base de la app', () => {
    const viejo = { ...casera, kcal: 1 };
    expect(favoritosVigentes([viejo], [])).toEqual([casera]);
  });

  test('los propios con lo guardado ahora, también si se volvió a crear con el mismo código', () => {
    const editado = { ...propio, kcal: 200 };
    expect(favoritosVigentes([propio], [editado])).toEqual([editado]);
    const recreado = { ...propio, id: 'propio:b', kcal: 300 };
    expect(favoritosVigentes([propio], [recreado])).toEqual([recreado]);
    // y si los dos eran favoritos, queda uno
    expect(favoritosVigentes([recreado, propio], [recreado])).toEqual([recreado]);
  });

  test('si ya no está, queda como se guardó; los envasados, siempre como se guardaron', () => {
    const borrada = { ...base, id: 'casera:no-existe' };
    expect(favoritosVigentes([borrada, propio, envasado], [])).toEqual([borrada, propio, envasado]);
  });
});

test('leer descarta lo inválido, lo que no puede ser favorito y los repetidos', () => {
  expect(leerFavoritosGuardados([casera, { ...envasado, kcal: -1 }, manual, propio, casera])).toEqual([
    casera,
    propio,
  ]);
  expect(leerFavoritosGuardados(null)).toEqual([]);
  expect(leerFavoritosGuardados({})).toEqual([]);
});

test('etiqueta de la estrella según si ya es favorito', () => {
  expect(etiquetaFavorito('Milanesa', false)).toBe('Agregar Milanesa a favoritos');
  expect(etiquetaFavorito('Milanesa', true)).toBe('Sacar Milanesa de favoritos');
});

test('pestañas del buscador: Favoritos primero si hay alguno, al final si no', () => {
  expect(pestanasBuscador(true)).toEqual(['favoritos', 'resultados', 'recientes']);
  expect(pestanaInicial(true)).toBe('favoritos');
  expect(pestanasBuscador(false)).toEqual(['resultados', 'recientes', 'favoritos']);
  expect(pestanaInicial(false)).toBe('resultados');
});
