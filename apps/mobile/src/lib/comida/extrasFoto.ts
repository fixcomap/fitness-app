// "¿Tenía algo de esto?": lo que la foto no ve bien (aceite, manteca, mayonesa, salsas) y se suma
// a mano en el resultado. Cada elección es un ítem más, buscado en la base del celu como los demás.
// Funciones puras.
import { buscarAlimentoDeItem, type BaseLocal } from '../coach/alimentoDeAccion';
import type { ItemComida } from '../coach/acciones';
import { ALIMENTOS_CASEROS, normalizar, type Alimento } from './alimentos';
import { FUENTE_ESTIMADO_FOTO, type ItemResultado } from './fotoIa';
import { porcionDe } from './porciones';

export type OpcionExtra = 'aceite' | 'manteca' | 'mayonesa' | 'salsa-tomate' | 'salsa-blanca' | 'salsa-golf';
export type ChipExtra = 'aceite' | 'manteca' | 'mayonesa' | 'salsa';
export type Medida = 'cucharadita' | 'cucharada' | 'ml';

export const CHIPS_EXTRA: readonly ChipExtra[] = ['aceite', 'manteca', 'mayonesa', 'salsa'];
export const SALSAS: readonly OpcionExtra[] = ['salsa-tomate', 'salsa-blanca', 'salsa-golf'];
export const MEDIDA_INICIAL: Medida = 'cucharada';
// El aceite también en ml (5 ml, una cucharadita; 15 ml, una cucharada), pasado a gramos con su densidad.
export const DENSIDAD_ACEITE = 0.92; // g/ml
const ML_ACEITE = [5, 10, 15, 30] as const;
const ML_INICIAL = 15;

export function medidasDe(opcion: OpcionExtra): Medida[] {
  return opcion === 'aceite' ? ['cucharadita', 'cucharada', 'ml'] : ['cucharadita', 'cucharada'];
}

// Las cantidades que se ofrecen: 1, 2 o 3 cucharadas; 5, 10, 15 o 30 ml.
export function cantidadesDe(medida: Medida): readonly number[] {
  return medida === 'ml' ? ML_ACEITE : [1, 2, 3];
}

const gramosDeMl = (ml: number) => Math.round(ml * DENSIDAD_ACEITE * 10) / 10;

export const NOMBRE_CHIP: Record<ChipExtra, string> = {
  aceite: 'Aceite',
  manteca: 'Manteca',
  mayonesa: 'Mayonesa',
  salsa: 'Salsa',
};

// Cada opción es una comida casera (con porciones de cucharada y cucharadita).
const CASERA: Record<OpcionExtra, string> = {
  aceite: 'casera:aceite',
  manteca: 'casera:manteca',
  mayonesa: 'casera:mayonesa',
  'salsa-tomate': 'casera:salsa-tomate',
  'salsa-blanca': 'casera:salsa-blanca',
  'salsa-golf': 'casera:salsa-golf',
};

export function caseraDe(opcion: OpcionExtra, caseras: readonly Alimento[] = ALIMENTOS_CASEROS): Alimento {
  const casera = caseras.find((a) => a.id === CASERA[opcion]);
  if (!casera) throw new Error(`Falta la comida casera ${CASERA[opcion]}`);
  return casera;
}

export const chipDe = (opcion: OpcionExtra): ChipExtra => (SALSAS.includes(opcion) ? 'salsa' : (opcion as ChipExtra));

// Lo que ya encontró la IA. "Atún en aceite" o "Medialuna de manteca" no son aceite ni manteca agregados;
// "Ravioles (sin salsa)" tampoco es salsa.
const DETECTA: Record<ChipExtra, RegExp> = {
  aceite: /^aceite\b/,
  manteca: /^manteca\b/,
  mayonesa: /\bmayonesa\b/,
  salsa: /\b(salsa|tuco|ketchup|bechamel|golf)\b/,
};

// Los chips que no se ofrecen porque la IA ya lo encontró en la foto (sólo cuentan sus ítems, no los agregados
// acá). También los ingredientes de un plato: la mayonesa de la hamburguesa.
export function chipsDetectados(items: readonly ItemResultado[]): Set<ChipExtra> {
  const nombres = items
    .filter((i) => !i.extra)
    .flatMap((i) => [i.alimento.nombre, ...(i.alimento.ingredientes ?? []).map((x) => x.alimento.nombre)])
    .map((nombre) => normalizar(nombre).replace(/\bsin salsa\b/g, ''));
  return new Set(CHIPS_EXTRA.filter((chip) => nombres.some((n) => DETECTA[chip].test(n))));
}

// El ítem de una elección: "2 cucharadas de mayonesa", buscado como un ítem del coach.
export function itemExtra(
  opcion: OpcionExtra,
  medida: Medida,
  cantidad: number,
  base: BaseLocal,
): ItemResultado {
  const casera = caseraDe(opcion, base.caseras);
  const porcion = casera.porciones.find((p) => p.nombre === medida);
  const gramosPorUnidad = porcion?.gramos ?? (medida === 'cucharada' ? 15 : 5);
  const item: ItemComida = {
    busqueda: casera.nombre,
    estado: 'no-aplica',
    estadoAsumido: false,
    cantidad: medida === 'ml' ? { gramos: gramosDeMl(cantidad) } : { unidades: cantidad, porcion: medida, gramosPorUnidad },
    estimado: { kcal: casera.kcal, proteinas: casera.proteinas, carbos: casera.carbos, grasas: casera.grasas },
  };
  const { alimento, cantidad: enAlimento, donde } = buscarAlimentoDeItem(item, base, FUENTE_ESTIMADO_FOTO);
  return { alimento, cantidad: enAlimento, donde, confianza: 1, extra: opcion };
}

export const tieneExtra = (items: readonly ItemResultado[], opcion: OpcionExtra) =>
  items.some((i) => i.extra === opcion);

// Lo elegido en la tarjeta, leído del ítem: si se cambió a mano a otra cantidad (otros gramos, 1½…), null.
export function eleccionDe(item: ItemResultado): { medida: Medida; cantidad: number } | null {
  const c = item.cantidad;
  if (c.modo === 'gramos') {
    const ml = item.extra === 'aceite' ? ML_ACEITE.find((m) => gramosDeMl(m) === c.gramos) : undefined;
    return ml === undefined ? null : { medida: 'ml', cantidad: ml };
  }
  if (c.modo === 'ml') return null; // la tarjeta carga el aceite en gramos
  if (!cantidadesDe('cucharada').includes(c.unidades)) return null;
  const nombre = porcionDe(item.alimento, c.porcion)?.nombre;
  return nombre === 'cucharada' || nombre === 'cucharadita' ? { medida: nombre, cantidad: c.unidades } : null;
}

// Al cambiar de medida, la cantidad sigue si tiene sentido (2 cucharaditas → 2 cucharadas); de cucharadas
// a ml o al revés, la inicial (15 ml o 1).
export function cantidadAlCambiarMedida(medida: Medida, anterior: number | undefined): number {
  if (anterior !== undefined && cantidadesDe(medida).includes(anterior)) return anterior;
  return medida === 'ml' ? ML_INICIAL : 1;
}

// Prender una opción la suma al final (1 cucharada); apagarla la saca.
export function alternarExtra(items: readonly ItemResultado[], opcion: OpcionExtra, base: BaseLocal): ItemResultado[] {
  if (tieneExtra(items, opcion)) return items.filter((i) => i.extra !== opcion);
  return [...items, itemExtra(opcion, MEDIDA_INICIAL, 1, base)];
}

// Cambiar la medida o la cantidad de una opción ya elegida (queda en su lugar).
export function cambiarExtra(
  items: readonly ItemResultado[],
  opcion: OpcionExtra,
  medida: Medida,
  cantidad: number,
  base: BaseLocal,
): ItemResultado[] {
  return items.map((i) => (i.extra === opcion ? itemExtra(opcion, medida, cantidad, base) : i));
}

// "Nada": saca lo que se haya elegido (lo de la IA queda).
export function quitarExtras(items: readonly ItemResultado[], opciones?: readonly OpcionExtra[]): ItemResultado[] {
  return items.filter((i) => !i.extra || (opciones !== undefined && !opciones.includes(i.extra)));
}
