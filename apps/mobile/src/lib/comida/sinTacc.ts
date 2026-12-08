// "Sin TACC": los productos envasados (de la base de Argentina o de los comunes) que Open Food Facts marca con una
// etiqueta de sin gluten (ver reglaSinTacc.ts). La lista la arma scripts/sin-tacc.mjs (src/data/sinTacc.json);
// acá sólo se lee. Las caseras, los propios y lo estimado nunca se marcan: no hay un dato seguro.
import sinTaccJson from '../../data/sinTacc.json';
import type { Alimento } from './alimentos';
import type { FilaBuscador } from './openFoodFacts';

const CODIGOS = new Set<string>((sinTaccJson as { codigos: string[] }).codigos);

export const TEXTO_SIN_TACC = 'Sin TACC';
// La aclaración va en el producto y una vez arriba del filtro. Nunca decir "apto celíacos": el dato no es oficial.
export const AVISO_SIN_TACC = 'Según los datos de Open Food Facts. Confirmá el logo Sin TACC en el envase.';

export const esSinTacc = (alimento: Pick<Alimento, 'origen' | 'codigo'>): boolean =>
  alimento.origen === 'envasado' && !!alimento.codigo && CODIGOS.has(alimento.codigo);

// El filtro del buscador: solo los alimentos Sin TACC. Un título queda solo si tiene alguno debajo.
export function filtrarSinTacc(filas: readonly FilaBuscador[]): FilaBuscador[] {
  const quedan = filas.filter((f) => f.tipo === 'titulo' || (f.tipo === 'alimento' && esSinTacc(f.alimento)));
  return quedan.filter((f, i) => f.tipo !== 'titulo' || (quedan[i + 1] !== undefined && quedan[i + 1].tipo !== 'titulo'));
}
