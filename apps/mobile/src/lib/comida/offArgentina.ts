// La base de Open Food Facts de Argentina (src/data/offArgentina.json): miles de productos con país Argentina y
// valores creíbles, sin revisar a mano. La arma scripts/off-argentina.mjs; acá sólo se lee.
//
// Sirve para el código de barras sin conexión y va al final de los resultados del buscador, nunca mezclada con
// las caseras ni con los comunes. Por código de barras gana lo que el usuario cargó o corrigió a mano; después,
// los comunes de Argentina (revisados o verificados a mano), que ganan sobre todo lo que vino de Open Food Facts:
// lo ya usado y esta base.
import filasJson from '../../data/offArgentina.json';
import { buscarAlimentos, textoBusqueda, type Alimento } from './alimentos';
import { ALIMENTOS_COMUNES, FUENTE_OPEN_FOOD_FACTS } from './comunes';
import { alimentoDesdeOff, buscarPorCodigo, esNombreLatino } from './openFoodFacts';

// Lo que guarda el script de cada ficha para saber si se toma en ml (lo mira esLiquidoOff).
interface Pistas {
  quantity?: string;
  product_quantity_unit?: string;
  serving_quantity_unit?: string;
  nutrition_data_per?: string;
  categories_tags?: string[];
}

// [código, nombre, marca, kcal, proteínas, carbos, grasas, alcohol, porción, gramos de la porción, pistas]
export type FilaOff = [
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  number | null,
  string,
  number | null,
  Pistas | 0,
];

const FILAS = filasJson as unknown as readonly FilaOff[];

export const fuenteOffArgentina = (codigo: string) =>
  `${FUENTE_OPEN_FOOD_FACTS}, base de Argentina sin revisar: producto ${codigo}`;

// Una fila como alimento: la misma ficha que daría Open Food Facts en vivo (mismo id), sin foto.
export function alimentoDeFila(fila: FilaOff): Alimento | null {
  const [code, nombre, marca, kcal, proteinas, carbos, grasas, alcohol, porcion, gramosPorcion, pistas] = fila;
  const alimento = alimentoDesdeOff({
    code,
    product_name: nombre,
    brands: marca,
    nutriments: {
      'energy-kcal_100g': kcal,
      proteins_100g: proteinas,
      carbohydrates_100g: carbos,
      fat_100g: grasas,
      ...(alcohol !== null && { alcohol_100g: alcohol }),
    },
    serving_size: porcion,
    serving_quantity: gramosPorcion,
    ...(pistas || {}),
  });
  if (!alimento || !esNombreLatino(alimento.nombre)) return null;
  return { ...alimento, fuente: fuenteOffArgentina(code) };
}

// Los códigos de los comunes: lo curado gana, así que de esta base no se usan.
const CODIGOS_COMUNES = new Set(ALIMENTOS_COMUNES.map((a) => a.codigo).filter((c): c is string => !!c));

// Se arman recién cuando se usan (son miles): el índice por código y el texto para buscar.
let porCodigo: Map<string, FilaOff> | null = null;
let textos: TextoFila[] | null = null;

function indice(filas: readonly FilaOff[]) {
  return new Map(filas.filter((f) => !CODIGOS_COMUNES.has(f[0])).map((f) => [f[0], f]));
}

export function buscarCodigoOffArgentina(codigo: string, filas: readonly FilaOff[] = FILAS): Alimento | null {
  const mapa = filas === FILAS ? (porCodigo ??= indice(FILAS)) : indice(filas);
  const fila = mapa.get(codigo.trim());
  return fila ? alimentoDeFila(fila) : null;
}

// Si vino tal cual de Open Food Facts (de la búsqueda, del código o de esta base): no lo tocó el usuario.
export const vinoDeOpenFoodFacts = (a: Alimento) => a.origen === 'envasado';

// Un código de barras sin internet. Primero lo que el usuario cargó o corrigió a mano (sus alimentos y, entre
// los ya usados, los que no vinieron tal cual de Open Food Facts); después los comunes de Argentina; después lo
// ya usado que vino de Open Food Facts y, por último, esta base.
export function buscarCodigoSinConexion(
  codigo: string,
  propios: readonly Alimento[],
  usados: readonly Alimento[],
  filas: readonly FilaOff[] = FILAS,
): Alimento | null {
  const usadosDeOff = usados.filter(vinoDeOpenFoodFacts);
  const usadosAMano = usados.filter((a) => !vinoDeOpenFoodFacts(a));
  return (
    buscarPorCodigo(propios, codigo) ??
    buscarPorCodigo(usadosAMano, codigo) ??
    buscarPorCodigo(ALIMENTOS_COMUNES, codigo) ??
    buscarPorCodigo(usadosDeOff, codigo) ??
    buscarCodigoOffArgentina(codigo, filas)
  );
}

// Para que buscar entre miles sea rápido: primero se filtran las filas que tienen todas las palabras (en el
// nombre o la marca, ya pasados a texto de búsqueda) y recién esas se ordenan como el resto del buscador.
const MAXIMO_CANDIDATOS = 300;
export const MAXIMO_OFF_ARGENTINA = 20;

export function buscarEnOffArgentina(
  texto: string,
  limite = MAXIMO_OFF_ARGENTINA,
  filas: readonly FilaOff[] = FILAS,
): Alimento[] {
  const consulta = textoBusqueda(texto);
  if (!consulta) return [];
  const lista = filas === FILAS ? (textos ??= textosDe(FILAS)) : textosDe(filas);
  const palabras = consulta.split(' ');
  // Antes del tope, los que tienen lo buscado al principio del nombre (si no, con "leche" quedarían afuera las
  // leches entre tantos productos que la llevan).
  const coinciden = lista.filter(({ todo }) => palabras.every((p) => todo.includes(p)));
  const candidatos = coinciden
    .map((x) => ({ x, orden: x.nombre.startsWith(consulta) ? 0 : x.nombre.startsWith(palabras[0]) ? 1 : 2 }))
    .sort((a, b) => a.orden - b.orden)
    .slice(0, MAXIMO_CANDIDATOS)
    .map(({ x }) => alimentoDeFila(x.fila))
    .filter((a): a is Alimento => a !== null);
  return buscarAlimentos(texto, candidatos, limite);
}

interface TextoFila {
  fila: FilaOff;
  nombre: string;
  todo: string; // nombre y marca
}

const textosDe = (filas: readonly FilaOff[]): TextoFila[] =>
  filas
    .filter((f) => !CODIGOS_COMUNES.has(f[0]))
    .map((fila) => {
      const nombre = textoBusqueda(fila[1]);
      return { fila, nombre, todo: ` ${nombre} ${textoBusqueda(fila[2])}` };
    });
