// Foto del plato con IA (POST /comida/foto): cómo se achica la foto, cómo se lee la respuesta, cómo se
// buscan los alimentos en la base del celu (igual que las comidas del coach) y cómo se cargan al diario.
// Funciones puras.
import { buscarAlimentoDeItem, type BaseLocal, type DondeSeEncontro } from '../coach/alimentoDeAccion';
import type { ItemComida } from '../coach/acciones';
import { ErrorApi } from '../api';
import {
  crearPlato,
  escalarPlato,
  esPlato,
  gramosPlato,
  MAXIMO_GRAMOS_PLATO,
  normalizar,
  type Alimento,
  type Ingrediente,
} from './alimentos';
import { agregarRegistro, nuevoRegistro, type Comida, type RegistroComida } from './diario';
import type { OpcionExtra } from './extrasFoto';
import { gramosDe, LIMITES_CANTIDAD, type Cantidad } from './porciones';
import { LIMITES_ALIMENTO } from './propios';
import type { IngredienteFoto, ItemFoto } from './respuestaFoto';

export { leerResultadoFoto, type IngredienteFoto, type ItemFoto } from './respuestaFoto';

// La foto se achica en el celu antes de mandarla: JPEG (las del iPhone vienen en HEIC), lado mayor
// 1600 px y calidad 80. Así pesa unos cientos de KB y entra en el máximo de la API (2 MB).
export const LADO_MAYOR = 1600;
export const CALIDAD_JPEG = 0.8;

export const FUENTE_ESTIMADO_FOTO = 'Estimación de la foto: valores aproximados.';
export const FUENTE_PLATO_FOTO = 'Plato de la foto: la suma de sus ingredientes.';
// Debajo de esto, la tarjeta avisa que la IA no está segura de ese alimento.
export const CONFIANZA_BAJA = 0.5;

// Cuánto achicar una foto de ancho × alto para que el lado mayor no pase de `maximo` (se conserva la
// proporción). null si ya es chica.
export function redimension(
  ancho: number,
  alto: number,
  maximo: number = LADO_MAYOR,
): { width: number } | { height: number } | null {
  if (!(ancho > 0) || !(alto > 0) || Math.max(ancho, alto) <= maximo) return null;
  return ancho >= alto ? { width: maximo } : { height: maximo };
}

// ── Los alimentos en la base del celu ──

const porCien = (valor: number, gramos: number, maximo: number) =>
  Math.min(maximo, Math.round((valor / gramos) * 1000) / 10);

// Como un ítem de registrar_comida del coach: se busca por nombre y, si no está, se usa lo que estimó
// la IA pasado a 100 g. Es la porción de un plato servido: el peso es el que se ve (no aplica crudo/cocido,
// salvo en los ingredientes de un plato, que lo traen).
export function itemComidaDeFoto(item: ItemFoto | IngredienteFoto): ItemComida {
  const { gramos } = item;
  return {
    busqueda: item.nombre,
    estado: 'estado' in item ? item.estado : 'no-aplica',
    estadoAsumido: false,
    cantidad: { gramos: Math.max(1, Math.round(gramos)) },
    estimado: {
      kcal: porCien(item.kcal, gramos, LIMITES_ALIMENTO.kcal100),
      proteinas: porCien(item.proteinas, gramos, 100),
      carbos: porCien(item.carbos, gramos, 100),
      grasas: porCien(item.grasas, gramos, 100),
    },
  };
}

export interface ItemResultado {
  alimento: Alimento; // en un plato compuesto, el plato con sus ingredientes
  cantidad: Cantidad; // editable en la pantalla
  // 'estimado' = no estaba en la base: valores aproximados de la IA. 'plato': armado con sus ingredientes,
  // cada uno buscado en la base (los que no están, aproximados).
  donde: DondeSeEncontro | 'plato';
  confianza: number;
  extra?: OpcionExtra; // sumado en "¿Tenía algo de esto?" (no lo encontró la IA)
}

// Un ingrediente se toma de la base sólo con el mismo nombre o con una palabra de más ("Arroz" → "Arroz
// blanco"); si no, queda aproximado con lo que estimó la IA ("Lentejas" no es "Guiso de lentejas").
export const PALABRAS_DE_MAS_INGREDIENTE = 1;

// Cada ingrediente en la base del celu, como un alimento más. Nunca otro plato de Recientes.
function resolverIngredientes(ingredientes: readonly IngredienteFoto[], base: BaseLocal): Ingrediente[] {
  const sinPlatos = { ...base, recientes: base.recientes.filter((a) => a.origen !== 'plato') };
  return ingredientes.map((i) => {
    const { alimento, cantidad } = buscarAlimentoDeItem(itemComidaDeFoto(i), sinPlatos, FUENTE_ESTIMADO_FOTO, {
      maximoPalabrasDeMas: PALABRAS_DE_MAS_INGREDIENTE,
    });
    return { alimento, gramos: gramosDe(alimento, cantidad) };
  });
}

export function resolverItemsFoto(items: readonly ItemFoto[], base: BaseLocal): ItemResultado[] {
  return items.map((item) => {
    if (item.ingredientes) {
      const ingredientes = resolverIngredientes(item.ingredientes, base);
      if (gramosPlato(ingredientes) <= MAXIMO_GRAMOS_PLATO) {
        const id = `plato:${normalizar(item.nombre)}`;
        const plato = crearPlato({ id, nombre: item.nombre, fuente: FUENTE_PLATO_FOTO, ingredientes });
        return { alimento: plato, cantidad: cantidadPlato(plato), donde: 'plato', confianza: item.confianza };
      }
    }
    const { alimento, cantidad, donde } = buscarAlimentoDeItem(itemComidaDeFoto(item), base, FUENTE_ESTIMADO_FOTO);
    return { alimento, cantidad, donde, confianza: item.confianza };
  });
}

// ── Los ingredientes de un plato en el resultado ──

const cantidadPlato = (plato: Alimento & { ingredientes: Ingrediente[] }): Cantidad => ({
  modo: 'gramos',
  gramos: gramosPlato(plato.ingredientes),
});

// Otra cantidad para un ítem (el − y + o los gramos escritos). En un plato, todos sus ingredientes en
// proporción, y el plato pesa lo que suman.
export function conCantidad(item: ItemResultado, cantidad: Cantidad): ItemResultado {
  if (!esPlato(item.alimento) || cantidad.modo !== 'gramos') return { ...item, cantidad };
  const plato = escalarPlato(item.alimento, cantidad.gramos);
  return { ...item, alimento: plato, cantidad: cantidadPlato(plato) };
}

// Los ingredientes nuevos de un plato (uno con otros gramos o uno menos). Sin ingredientes, el ítem se va;
// si pesaría de más, no cambia.
function conIngredientes(item: ItemResultado, ingredientes: Ingrediente[]): ItemResultado | null {
  if (!esPlato(item.alimento)) return item;
  if (ingredientes.length === 0) return null;
  if (gramosPlato(ingredientes) > MAXIMO_GRAMOS_PLATO) return item;
  const { id, nombre, fuente } = item.alimento;
  const plato = crearPlato({ id, nombre, fuente, ingredientes });
  return { ...item, alimento: plato, cantidad: cantidadPlato(plato) };
}

const reemplazar = (items: readonly ItemResultado[], i: number, nuevo: ItemResultado | null) =>
  items.flatMap((x, j) => (j !== i ? [x] : nuevo ? [nuevo] : []));

// Los gramos de un ingrediente (su − y +, o escritos): el plato pasa a pesar lo que suman.
export function cambiarIngrediente(
  items: readonly ItemResultado[],
  i: number,
  j: number,
  gramos: number,
): ItemResultado[] {
  const item = items[i];
  if (!item?.alimento.ingredientes?.[j]) return [...items];
  const { min, max } = LIMITES_CANTIDAD.gramos;
  const acotados = Math.min(max, Math.max(min, gramos));
  const ingredientes = item.alimento.ingredientes.map((x, k) => (k === j ? { ...x, gramos: acotados } : x));
  return reemplazar(items, i, conIngredientes(item, ingredientes));
}

// "+ Agregar ingrediente": lo elegido en el buscador va al final del plato, en gramos. Un plato no puede
// ser ingrediente de otro.
export function agregarIngrediente(
  items: readonly ItemResultado[],
  i: number,
  alimento: Alimento,
  gramos: number,
): ItemResultado[] {
  const item = items[i];
  if (!item?.alimento.ingredientes || alimento.origen === 'plato') return [...items];
  const { min, max } = LIMITES_CANTIDAD.gramos;
  const nuevo = { alimento, gramos: Math.min(max, Math.max(min, gramos)) };
  return reemplazar(items, i, conIngredientes(item, [...item.alimento.ingredientes, nuevo]));
}

// Sacar un ingrediente. Si era el último, se va el plato.
export function quitarIngrediente(items: readonly ItemResultado[], i: number, j: number): ItemResultado[] {
  const item = items[i];
  if (!item?.alimento.ingredientes?.[j]) return [...items];
  return reemplazar(items, i, conIngredientes(item, item.alimento.ingredientes.filter((_, k) => k !== j)));
}

// El diario con los alimentos de la foto agregados a esa comida (para "Agregar al diario"; el diario
// anterior queda para el Deshacer).
export function registrosConFoto(
  registros: readonly RegistroComida[],
  dia: string,
  comida: Comida,
  items: readonly Pick<ItemResultado, 'alimento' | 'cantidad'>[],
  ahora: Date,
  hoy: string,
  crearId?: () => string,
): RegistroComida[] {
  return items.reduce<RegistroComida[]>(
    (diario, { alimento, cantidad }) =>
      agregarRegistro(diario, nuevoRegistro(dia, comida, alimento, cantidad, ahora, crearId?.()), hoy),
    [...registros],
  );
}

// ── Errores ──

export const SIN_COMIDA = 'No encontré comida en la foto. Probá con otra en la que se vea bien el plato.';
const PROBA_DE_NUEVO = 'No pudimos analizar la foto. Revisá tu conexión y probá de nuevo.';
const FALLO = 'No pudimos analizar la foto. Probá de nuevo en un momento.';

// Qué mostrar si falla el pedido. reintentar: si tiene sentido mandar la misma foto de nuevo (si no,
// conviene otra foto o esperar).
export function errorFoto(error: unknown): { mensaje: string; reintentar: boolean } {
  if (!(error instanceof ErrorApi)) return { mensaje: FALLO, reintentar: true };
  switch (error.tipo) {
    case 'limite': // 429: el mensaje de la API ("Llegaste al límite de 10 fotos por hoy…")
    case 'no-disponible':
    case 'sin-url':
      return { mensaje: error.message, reintentar: false };
    case 'red':
    case 'tiempo':
      return { mensaje: PROBA_DE_NUEVO, reintentar: true };
    case 'pedido':
      // 422: la IA no quiso analizarla. 400, 413 o 415: la foto no se pudo leer.
      return error.status === 422
        ? { mensaje: SIN_COMIDA, reintentar: false }
        : { mensaje: 'No pudimos leer la foto. Probá con otra.', reintentar: false };
    default:
      return { mensaje: FALLO, reintentar: true };
  }
}
