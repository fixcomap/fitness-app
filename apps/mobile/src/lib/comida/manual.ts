// "Agregar manual": los valores de la etiqueta argentina (por porción) sin buscar el alimento. Funciones puras.
// Se valida y se pasa a "cada 100 g" con lo mismo que Crear alimento (propios.ts). Guardado en mis
// alimentos queda como propio; si no, como 'manual': sólo en ese día y fuera de recientes.
import type { Alimento } from './alimentos';
import {
  alimentoDesdeBorrador,
  BORRADOR_ALIMENTO_VACIO,
  erroresAlimento,
  leerValor,
  type BorradorAlimento,
  type UnidadPorcion,
} from './propios';

export const NOMBRE_MANUAL = 'Agregado manual';
export const FUENTE_MANUAL = 'Etiqueta cargada a mano, sólo para ese día';
export const PORCION_INICIAL = '100';

export interface BorradorManual {
  porcionGramos: string; // la porción de la etiqueta, en g o en ml
  unidadPorcion: UnidadPorcion; // en ml, el alimento queda líquido y se carga en ml
  kcal: string; // opcional: vacía → P×4 + C×4 + G×9
  proteinas: string;
  carbos: string;
  grasas: string;
  nombre: string; // opcional: vacío → "Agregado manual"
}

export type CampoManual = keyof BorradorManual;
export type ErroresManual = Partial<Record<CampoManual, string>>;

export const BORRADOR_MANUAL_VACIO: BorradorManual = {
  porcionGramos: PORCION_INICIAL,
  unidadPorcion: 'g',
  kcal: '',
  proteinas: '',
  carbos: '',
  grasas: '',
  nombre: '',
};

const MACROS = ['proteinas', 'carbos', 'grasas'] as const;
const FALTA: Record<(typeof MACROS)[number], string> = {
  proteinas: 'Escribí las proteínas (puede ser 0).',
  carbos: 'Escribí los carbohidratos (puede ser 0).',
  grasas: 'Escribí las grasas (puede ser 0).',
};

// Las kcal de los macros (P×4 + C×4 + G×9), o null si falta alguno.
export function kcalSugeridas(b: BorradorManual): number | null {
  const [p, c, g] = MACROS.map((campo) => leerValor(b[campo]));
  if (p === null || c === null || g === null) return null;
  return Math.round(p * 4 + c * 4 + g * 9);
}

// Al formulario de Crear alimento, con la porción como base y lo que falta completado.
function comoEtiqueta(b: BorradorManual): BorradorAlimento {
  const sugeridas = kcalSugeridas(b);
  return {
    ...BORRADOR_ALIMENTO_VACIO,
    nombre: b.nombre.trim() || NOMBRE_MANUAL,
    base: 'porcion',
    porcionGramos: b.porcionGramos,
    unidadPorcion: b.unidadPorcion,
    kcal: b.kcal.trim() || (sugeridas === null ? '' : String(sugeridas)),
    proteinas: b.proteinas,
    carbos: b.carbos,
    grasas: b.grasas,
  };
}

export function erroresManual(b: BorradorManual): ErroresManual {
  const e = erroresAlimento(comoEtiqueta(b));
  const errores: ErroresManual = {};
  if (e.nombre) errores.nombre = e.nombre;
  if (e.porcionGramos) errores.porcionGramos = e.porcionGramos;
  for (const campo of MACROS) {
    // En la etiqueta un macro vacío cuenta 0; acá son obligatorios.
    if (b[campo].trim() === '') errores[campo] = FALTA[campo];
    else if (e[campo]) errores[campo] = e[campo];
  }
  // Sin kcal ni macros completos no hay nada que calcular: el error ya está en los macros.
  if (e.kcal && b.kcal.trim() !== '') errores.kcal = e.kcal;
  return errores;
}

// El alimento listo (valores cada 100 g, con la porción de la etiqueta), o null si hay errores.
// guardar: queda en mis alimentos (propio); si no, sólo para ese día (manual).
export function alimentoManual(b: BorradorManual, id: string, guardar: boolean): Alimento | null {
  if (Object.keys(erroresManual(b)).length > 0) return null;
  const alimento = alimentoDesdeBorrador(comoEtiqueta(b), id);
  if (!alimento || guardar) return alimento;
  return { ...alimento, id: `manual:${id}`, origen: 'manual', fuente: FUENTE_MANUAL };
}

// ── Guardar en mis alimentos / Agregar a favoritos ──

// Un favorito tiene que quedar guardado: prender favoritos prende guardar, y apagar guardar apaga favoritos.
export interface OpcionesGuardado {
  guardar: boolean;
  favorito: boolean;
}

export const OPCIONES_GUARDADO_INICIALES: OpcionesGuardado = { guardar: false, favorito: false };

export function cambiarGuardar(o: OpcionesGuardado, guardar: boolean): OpcionesGuardado {
  return { guardar, favorito: guardar && o.favorito };
}

export function cambiarFavorito(o: OpcionesGuardado, favorito: boolean): OpcionesGuardado {
  return { guardar: o.guardar || favorito, favorito };
}
