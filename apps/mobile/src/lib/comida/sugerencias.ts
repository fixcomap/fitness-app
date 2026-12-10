// Sugerencias para el macro que falta: 2 o 3 alimentos ricos en ese macro que entran en las kcal que quedan.
// Primero los que el usuario ya come (favoritos y recientes), después los caseros. Funciones puras.
import { ALIMENTOS_CASEROS, esManual, esPlato, type Alimento } from './alimentos';
import { cantidadInicial, nutrientesCantidad, type Cantidad } from './porciones';

// Solo proteína y carbos: quedarse corto de grasas casi no pasa (casi todo tiene), y lo que más aporta son
// embutidos y frituras, que no tiene sentido sugerir.
export type MacroSugerido = 'proteinas' | 'carbos';

// Cuánto tiene que faltar para que valga la pena sugerir (g).
const FALTA_MINIMA: Record<MacroSugerido, number> = { proteinas: 15, carbos: 40 };
// Un alimento "rico en" el macro: qué parte de sus kcal vienen de ahí, y cuánto aporta como mínimo la porción.
const PARTE_MINIMA: Record<MacroSugerido, number> = { proteinas: 0.25, carbos: 0.5 };
const APORTE_MINIMO: Record<MacroSugerido, number> = { proteinas: 8, carbos: 15 };
const KCAL_POR_GRAMO = 4; // proteína y carbos
export const KCAL_MINIMAS_PARA_SUGERIR = 100;
// Una porción de menos de esto es un condimento o un agregado, no algo para comer.
const KCAL_MINIMAS_PORCION = 80;
const MAXIMO_SUGERENCIAS = 3;

export const NOMBRE_MACRO: Record<MacroSugerido, string> = { proteinas: 'proteína', carbos: 'carbohidratos' };

export interface MetaMacro {
  actual: number;
  meta: number;
}

// El macro que más falta (en proporción a su meta), si falta lo suficiente; null si no hace falta sugerir.
export function macroQueFalta(
  macros: Record<MacroSugerido, MetaMacro>,
  kcalQueQuedan: number,
): { macro: MacroSugerido; falta: number } | null {
  if (kcalQueQuedan < KCAL_MINIMAS_PARA_SUGERIR) return null;
  let elegido: { macro: MacroSugerido; falta: number; proporcion: number } | null = null;
  for (const macro of Object.keys(FALTA_MINIMA) as MacroSugerido[]) {
    const { actual, meta } = macros[macro];
    const falta = Math.round(meta - actual);
    if (meta <= 0 || falta < FALTA_MINIMA[macro]) continue;
    const proporcion = falta / meta;
    if (!elegido || proporcion > elegido.proporcion) elegido = { macro, falta, proporcion };
  }
  return elegido && { macro: elegido.macro, falta: elegido.falta };
}

export interface Sugerencia {
  alimento: Alimento;
  cantidad: Cantidad; // la porción inicial (la misma que propone el buscador)
  kcal: number;
  gramosMacro: number;
}

// Lo que se sirve de a cucharada (miel, mayonesa, queso crema) o un aceite: condimentos, no una sugerencia.
function esCondimento(alimento: Alimento, cantidad: Cantidad): boolean {
  if (cantidad.modo === 'unidades' && /cuchar/i.test(alimento.porciones[cantidad.porcion]?.nombre ?? '')) return true;
  return /^aceite/i.test(alimento.nombre);
}

function evaluar(alimento: Alimento, macro: MacroSugerido, kcalQueQuedan: number): (Sugerencia & { parte: number }) | null {
  if (esPlato(alimento) || esManual(alimento)) return null;
  const cantidad = cantidadInicial(alimento);
  if (esCondimento(alimento, cantidad)) return null;
  const n = nutrientesCantidad(alimento, cantidad);
  if (n.kcal < KCAL_MINIMAS_PORCION || n.kcal > kcalQueQuedan || n[macro] < APORTE_MINIMO[macro]) return null;
  const parte = (n[macro] * KCAL_POR_GRAMO) / n.kcal;
  if (parte < PARTE_MINIMA[macro]) return null;
  return { alimento, cantidad, kcal: n.kcal, gramosMacro: Math.round(n[macro]), parte };
}

// Hasta 3: los del usuario (favoritos, después recientes) que sirvan, y si no alcanzan, caseros: en proteína,
// los más proteicos (más proteína por kcal); en carbos, los que más aportan. Sin repetir.
export function sugerirPara(
  macro: MacroSugerido,
  kcalQueQuedan: number,
  { favoritos, recientes, caseros = ALIMENTOS_CASEROS }: { favoritos: readonly Alimento[]; recientes: readonly Alimento[]; caseros?: readonly Alimento[] },
): Sugerencia[] {
  const vistos = new Set<string>();
  const sirven = (lista: readonly Alimento[]) =>
    lista.flatMap((a) => {
      if (vistos.has(a.id)) return [];
      vistos.add(a.id);
      const s = evaluar(a, macro, kcalQueQuedan);
      return s ? [s] : [];
    });
  const propios = sirven([...favoritos, ...recientes]);
  const deCasa = sirven(caseros).sort((a, b) =>
    macro === 'proteinas' ? b.parte - a.parte : b.gramosMacro - a.gramosMacro,
  );
  return [...propios, ...deCasa].slice(0, MAXIMO_SUGERENCIAS).map(({ parte: _parte, ...s }) => s);
}
