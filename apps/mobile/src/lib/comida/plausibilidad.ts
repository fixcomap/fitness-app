// ¿Los valores de un producto son creíbles? Que las kcal cierren con los macros y que estén en un rango
// razonable para su categoría. Lo usa el script de los comunes de Argentina (scripts/comunes-argentina.mjs,
// que lo importa directo con Node: este archivo no importa nada) y el buscador para Open Food Facts en vivo.

export const RANGOS_KCAL = {
  // Varias gaseosas de Argentina se reformularon con menos azúcar: la Coca-Cola Original tiene 30 kcal/100 ml.
  gaseosa: { min: 20, max: 55 },
  'gaseosa-zero': { min: 0, max: 5 },
  // Levité y otras con azúcar llegan a 35–36.
  'agua-saborizada': { min: 0, max: 40 },
  // Los reducidos en azúcar, con edulcorantes (Baggio Pronto Multifruta), andan por 25.
  jugo: { min: 20, max: 60 },
  cerveza: { min: 30, max: 60 },
  leche: { min: 30, max: 70 },
  chocolatada: { min: 55, max: 100 },
  yogur: { min: 40, max: 130 },
  postre: { min: 90, max: 170 },
  'queso-untable': { min: 130, max: 320 },
  manteca: { min: 650, max: 760 },
  'dulce-leche': { min: 280, max: 340 },
  galletitas: { min: 350, max: 520 },
  // Los de merengue o blancos (Capitán del Espacio blanco) andan por 360.
  alfajor: { min: 350, max: 500 },
  panificado: { min: 230, max: 320 }, // pan: lactal, de hamburguesa, de pancho
  'budin-pasteleria': { min: 330, max: 450 },
  'tostadas-crackers': { min: 380, max: 480 },
  snack: { min: 450, max: 600 },
  golosina: { min: 380, max: 600 },
  cereal: { min: 330, max: 420 },
  fiambre: { min: 90, max: 350 },
  queso: { min: 250, max: 420 },
} as const;

export type CategoriaComun = keyof typeof RANGOS_KCAL;

export const esCategoriaComun = (x: unknown): x is CategoriaComun =>
  typeof x === 'string' && Object.prototype.hasOwnProperty.call(RANGOS_KCAL, x);

// Cada 100 g o 100 ml. alcohol en % vol (como lo guarda Open Food Facts); fibra y polioles en gramos.
export interface ValoresARevisar {
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
  alcohol?: number;
  fibra?: number;
  polioles?: number;
}

// Gramos de alcohol por cada % vol en 100 ml.
export const GRAMOS_ALCOHOL_POR_GRADO = 0.789;
// Las kcal cierran si están a ±15 % de lo que dan los macros, o a ±5 kcal (para lo que casi no tiene).
export const TOLERANCIA_CIERRE = { relativa: 0.15, absoluta: 5 } as const;
// Una cerveza sin el % de alcohol en la ficha: lo que sobra de kcal tiene que ser alcohol de entre 3 y 9 %.
const ALCOHOL_CERVEZA = { min: 3, max: 9 } as const;

// Lo que dan los macros (Atwater): proteínas y carbos 4, grasas 9, alcohol 7, polioles y fibra 2.
export function kcalDeMacros(v: ValoresARevisar): number {
  const polioles = Math.min(v.polioles ?? 0, v.carbos);
  return (
    v.proteinas * 4 +
    (v.carbos - polioles) * 4 +
    polioles * 2 +
    v.grasas * 9 +
    (v.fibra ?? 0) * 2 +
    (v.alcohol ?? 0) * GRAMOS_ALCOHOL_POR_GRADO * 7
  );
}

export function cierranLasKcal(v: ValoresARevisar): boolean {
  const esperado = kcalDeMacros(v);
  const margen = Math.max(esperado * TOLERANCIA_CIERRE.relativa, TOLERANCIA_CIERRE.absoluta);
  return Math.abs(v.kcal - esperado) <= margen;
}

// Por qué no pasa: faltan valores, los macros no tienen sentido, las kcal no cierran o (cerrando) están
// fuera del rango de su categoría.
export type Revision =
  | { ok: true; alcoholInferido?: number }
  | { ok: false; tipo: 'faltan' | 'macros' | 'cierre' | 'rango'; motivo: string };

const redondear1 = (x: number) => Math.round(x * 10) / 10;

// Si los valores son creíbles. Sin categoría, sólo se mira que cierren.
export function revisarValores(v: ValoresARevisar, categoria?: CategoriaComun): Revision {
  const numeros = [v.kcal, v.proteinas, v.carbos, v.grasas];
  if (numeros.some((x) => !Number.isFinite(x) || x < 0)) return { ok: false, tipo: 'faltan', motivo: 'faltan valores' };
  if (v.proteinas + v.carbos + v.grasas > 101) {
    return { ok: false, tipo: 'macros', motivo: 'los macros suman más de 100 g' };
  }
  const cierre = revisarCierre(v, categoria);
  if (!cierre.ok) return cierre;
  if (categoria) {
    const rango = RANGOS_KCAL[categoria];
    if (v.kcal < rango.min || v.kcal > rango.max) {
      return {
        ok: false,
        tipo: 'rango',
        motivo: `${redondear1(v.kcal)} kcal fuera de ${rango.min}–${rango.max} para ${categoria}`,
      };
    }
  }
  return cierre;
}

function revisarCierre(v: ValoresARevisar, categoria?: CategoriaComun): Revision {
  if (cierranLasKcal(v)) return { ok: true };
  if (categoria === 'cerveza' && v.alcohol === undefined) {
    const alcohol = (v.kcal - kcalDeMacros(v)) / 7 / GRAMOS_ALCOHOL_POR_GRADO;
    if (alcohol >= ALCOHOL_CERVEZA.min && alcohol <= ALCOHOL_CERVEZA.max) {
      return { ok: true, alcoholInferido: redondear1(alcohol) };
    }
  }
  return {
    ok: false,
    tipo: 'cierre',
    motivo: `las kcal no cierran: ${redondear1(v.kcal)} declaradas, ${redondear1(kcalDeMacros(v))} por los macros`,
  };
}

// ── Productos sin categoría (la base de Open Food Facts de Argentina, scripts/off-argentina.mjs) ──

// Más que esto cada 100 g no tiene nada (el aceite, grasa pura, tiene 884).
export const MAXIMO_KCAL = 900;

// Sin categoría: que estén los cuatro valores, que los macros no sumen más de 100 g, que las kcal cierren con
// ellos (4-4-9, ±15 %) y que no pasen de MAXIMO_KCAL.
export function revisarGenerico(v: ValoresARevisar): Revision {
  const revision = revisarValores(v);
  if (!revision.ok) return revision;
  if (v.kcal > MAXIMO_KCAL) {
    return { ok: false, tipo: 'rango', motivo: `${redondear1(v.kcal)} kcal: más de ${MAXIMO_KCAL} cada 100 g` };
  }
  return revision;
}

// Lo que se mira de una ficha de Open Food Facts para saber si los valores "cada 100 g" son en realidad los de
// una porción.
export interface FichaPorcion {
  nutrition_data_per?: unknown;
  serving_quantity?: unknown;
  nutriments?: Record<string, unknown> | null;
}

const numeroFicha = (x: unknown): number | null => {
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
};

// Si parece cargada por porción: la tabla dice que es por porción y no se sabe cuánto pesa (no se puede pasar a
// 100 g), o los valores cada 100 g y por porción son iguales con una porción que no es de 100 (copiaron los de
// la porción como si fueran cada 100 g).
export function pareceCargadoPorPorcion(ficha: FichaPorcion): boolean {
  const porcion = numeroFicha(ficha.serving_quantity);
  const por = typeof ficha.nutrition_data_per === 'string' ? ficha.nutrition_data_per.toLowerCase() : '';
  if (por === 'serving' && porcion === null) return true;
  const n = ficha.nutriments ?? {};
  const cada100 = numeroFicha(n['energy-kcal_100g']);
  const enPorcion = numeroFicha(n['energy-kcal_serving']);
  if (porcion === null || cada100 === null || enPorcion === null) return false;
  return Math.abs(porcion - 100) > 5 && Math.abs(cada100 - enPorcion) < 0.5;
}
