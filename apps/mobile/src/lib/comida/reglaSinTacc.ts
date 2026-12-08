// Cuándo un producto de Open Food Facts se marca "Sin TACC". La usa scripts/sin-tacc.mjs, que la importa directo
// con Node: este archivo no importa nada.
//
// Solo si Open Food Facts lo dice con una etiqueta (label) de sin gluten: "No gluten" (en:no-gluten) o
// "Sin TACC" (es:sin-tacc). Nunca se deduce de los ingredientes. Y si la ficha se contradice (dice que tiene
// gluten entre los alérgenos o entre las trazas), no se marca: un dato que no es seguro no se marca.

export const ETIQUETAS_SIN_TACC: readonly string[] = ['en:no-gluten', 'es:sin-tacc'];
const GLUTEN = 'en:gluten';

export interface FichaEtiquetas {
  labels?: unknown;
  allergens?: unknown;
  traces?: unknown;
}

const lista = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);

export type MotivoSinTacc = 'marcado' | 'sin-etiqueta' | 'contradice-alergenos' | 'contradice-trazas';

export function motivoSinTacc(ficha: FichaEtiquetas): MotivoSinTacc {
  if (!lista(ficha.labels).some((l) => ETIQUETAS_SIN_TACC.includes(l))) return 'sin-etiqueta';
  if (lista(ficha.allergens).includes(GLUTEN)) return 'contradice-alergenos';
  if (lista(ficha.traces).includes(GLUTEN)) return 'contradice-trazas';
  return 'marcado';
}

export const esSinTaccSeguro = (ficha: FichaEtiquetas): boolean => motivoSinTacc(ficha) === 'marcado';
