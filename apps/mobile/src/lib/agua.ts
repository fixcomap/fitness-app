// Agua del día: cada vez que se toma algo se anota una toma (ml) en su día; el total del día es la suma.
// El objetivo sale del peso (35 ml por kg, redondeado a un vaso, entre 1,5 y 4 litros), salvo que se escriba
// a mano en Perfil. Es sólo un registro:
// no reta ni insiste si no se llega. Funciones puras; el guardado está en almacenamiento.ts.
import { DIAS_GUARDADOS, restarDias } from './comida/diario';
import { formatearNumero } from './formato';

export type OrigenAgua = 'app' | 'coach';

export interface TomaAgua {
  id: string;
  dia: string; // 'AAAA-MM-DD' en hora local
  ml: number;
  creado: string; // ISO
  origen: OrigenAgua;
  modificado?: string; // ISO: la última vez que se cambió (para juntar la copia en la nube)
}

export const VASO_ML = 250;
export const BOTELLA_ML = 500;
export const ML_POR_KG = 35;
export const OBJETIVO_AGUA = { min: 1500, max: 4000 } as const;
// Lo que se puede anotar de una vez (más que eso es un error de tipeo).
export const LIMITES_TOMA = { min: 50, max: 5000 } as const;

// 35 ml por kg, redondeado al vaso más cercano, entre 1.500 y 4.000 ml.
export function objetivoAgua(pesoKg: number): number {
  const redondeado = Math.round((pesoKg * ML_POR_KG) / VASO_ML) * VASO_ML;
  return Math.min(OBJETIVO_AGUA.max, Math.max(OBJETIVO_AGUA.min, redondeado));
}

// La meta escrita a mano en Perfil: de 50 en 50 ml, entre 1 y 6 litros.
export const META_AGUA = { min: 1000, max: 6000, paso: 50 } as const;

// Devuelve la meta redondeada a 50 ml, o null si no es válida.
export function validarMetaAgua(valor: number): number | null {
  if (!Number.isFinite(valor)) return null;
  const redondeada = Math.round(valor / META_AGUA.paso) * META_AGUA.paso;
  return redondeada >= META_AGUA.min && redondeada <= META_AGUA.max ? redondeada : null;
}

// El objetivo del día: la meta escrita a mano si hay (ya no sigue al peso); si no, la calculada por el peso.
export function objetivoAguaDe(pesoKg: number, metaManual: number | null): number {
  return metaManual ?? objetivoAgua(pesoKg);
}

export const tomaValida = (ml: number) => Number.isFinite(ml) && ml >= LIMITES_TOMA.min && ml <= LIMITES_TOMA.max;

// Suma la toma (redondeada al ml) y descarta los días más viejos que lo que se guarda de comida. Una toma
// fuera de rango no se anota.
export function agregarToma(tomas: readonly TomaAgua[], nueva: TomaAgua, hoy: string): TomaAgua[] {
  if (!tomaValida(nueva.ml)) return [...tomas];
  const limite = restarDias(hoy, DIAS_GUARDADOS);
  return [...tomas.filter((t) => t.dia > limite), { ...nueva, ml: Math.round(nueva.ml) }];
}

export function borrarToma(tomas: readonly TomaAgua[], id: string): TomaAgua[] {
  return tomas.filter((t) => t.id !== id);
}

// Las tomas de un día, de la primera a la última.
export function tomasDelDia(tomas: readonly TomaAgua[], dia: string): TomaAgua[] {
  return tomas.filter((t) => t.dia === dia).sort((a, b) => a.creado.localeCompare(b.creado));
}

export function totalDelDia(tomas: readonly TomaAgua[], dia: string): number {
  return tomas.reduce((suma, t) => (t.dia === dia ? suma + t.ml : suma), 0);
}

// Cuánto del objetivo se lleva, de 0 a 1 (pasarse no suma más).
export const progresoAgua = (total: number, objetivo: number) => (objetivo > 0 ? Math.min(1, total / objetivo) : 0);

// "1.250 ml".
export const textoMl = (ml: number) => `${formatearNumero(Math.round(ml))} ml`;

// "2,75 L" (para el objetivo, que es en vasos): sin ceros de más.
export function textoLitros(ml: number): string {
  const litros = Math.round(ml / 10) / 100;
  return `${String(litros).replace('.', ',')} L`;
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export function leerAguaGuardada(datos: unknown): TomaAgua[] {
  if (!Array.isArray(datos)) return [];
  return datos.filter(
    (t): t is TomaAgua =>
      !!t &&
      typeof t === 'object' &&
      typeof t.id === 'string' &&
      typeof t.dia === 'string' &&
      DIA.test(t.dia) &&
      typeof t.creado === 'string' &&
      !Number.isNaN(Date.parse(t.creado)) &&
      (t.origen === 'app' || t.origen === 'coach') &&
      typeof t.ml === 'number' &&
      tomaValida(t.ml),
  );
}
