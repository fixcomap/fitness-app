// Los "comunes de Argentina": productos de marca de consumo diario (Coca-Cola, Oreo, La Serenísima…) con los
// datos revisados de Open Food Facts, o verificados a mano con la etiqueta. Los arma
// scripts/comunes-argentina.mjs; acá sólo se leen. Se buscan junto con las caseras y los propios.
import comunesJson from '../../data/comunesArgentina.json';
import type { Alimento } from './alimentos';
import { leerPorcionOff } from './openFoodFacts';

interface ComunJson {
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  sinonimos?: string[];
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
  liquido?: boolean;
  densidad?: number;
  porcion?: { texto: string; cantidad: number | null } | null;
  nombreOff?: string;
  verificado?: { fecha: string; etiqueta: string };
}

export const FUENTE_OPEN_FOOD_FACTS = 'Open Food Facts (licencia ODbL)';

export function fuenteComun(c: Pick<ComunJson, 'codigo' | 'verificado'>): string {
  if (c.verificado) return `Etiqueta verificada a mano (${c.verificado.etiqueta}; ${c.verificado.fecha})`;
  return `${FUENTE_OPEN_FOOD_FACTS}, revisado: producto ${c.codigo}`;
}

// Como un envasado de Open Food Facts (mismo id): si el mismo producto aparece en la búsqueda en vivo, se
// queda esta versión revisada.
export function alimentoComun(c: ComunJson): Alimento {
  const porcion = c.porcion ? leerPorcionOff(c.porcion.texto, c.porcion.cantidad) : null;
  return {
    id: `off:${c.codigo}`,
    nombre: c.nombre,
    origen: 'envasado',
    marca: c.marca,
    codigo: c.codigo,
    imagen: null,
    kcal: c.kcal,
    proteinas: c.proteinas,
    carbos: c.carbos,
    grasas: c.grasas,
    porciones: porcion ? [porcion] : [],
    fuente: fuenteComun(c),
    ...(c.liquido ? { densidad: c.densidad ?? 1, liquido: true as const } : {}),
    ...(c.sinonimos?.length ? { sinonimos: c.sinonimos } : {}),
  };
}

export const ALIMENTOS_COMUNES: readonly Alimento[] = (comunesJson as ComunJson[]).map(alimentoComun);
