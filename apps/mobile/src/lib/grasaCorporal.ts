// Estimación de grasa corporal con cinta métrica: la fórmula de la Marina de EE. UU. (US Navy), versión en cm.
// Es una estimación, no un estudio médico: por eso se muestra como un rango (±3 puntos) y sin etiquetas.
// Todo lo de este archivo son funciones puras; el guardado está en almacenamiento.ts.
//
// Referencia: J. A. Hodgdon y M. B. Beckett, "Prediction of percent body fat for U.S. Navy men from body
// circumferences and height", Naval Health Research Center, informe 84-11 (1984),
// https://apps.dtic.mil/sti/pdfs/ADA143890.pdf (y el informe 84-29 para mujeres). Las constantes en cm son la
// conversión de uso común (ver Topend Sports, https://www.topendsports.com/testing/bodyfat-girths.htm, y
// LibreTexts, Physiology Labs, 3.2.04); el test la compara con la versión original en pulgadas.
//   Hombres: 495 / (1,0324 − 0,19077 × log10(cintura − cuello) + 0,15456 × log10(altura)) − 450
//   Mujeres: 495 / (1,29579 − 0,35004 × log10(cintura + cadera − cuello) + 0,22100 × log10(altura)) − 450
import type { Sexo } from './calorias';

export interface MedidasCuerpo {
  cuelloCm: number;
  cinturaCm: number;
  caderaCm?: number; // sólo mujeres
}

export interface MedicionCuerpo extends MedidasCuerpo {
  id: string;
  dia: string; // 'AAAA-MM-DD' en hora local: una por día
  medido: string; // ISO
  sexo: Sexo;
  alturaCm: number; // la del perfil al medir
  porcentaje: number; // estimado, con un decimal
}

// Lo que puede medir un adulto (cm). Afuera de esto, es un error de tipeo o de unidad.
export const LIMITES_MEDIDAS = {
  cuelloCm: { min: 20, max: 70 },
  cinturaCm: { min: 40, max: 200 },
  caderaCm: { min: 50, max: 200 },
} as const;

// Un resultado fuera de esto no es posible: algo se midió mal.
const PORCENTAJE_POSIBLE = { min: 2, max: 70 };
export const MARGEN_PUNTOS = 3;

const redondear1 = (x: number) => Math.round(x * 10) / 10;

// "38,5" o "38.5" → 38.5 (con un decimal); null si no es un número.
export function leerCm(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d+)?$/.test(limpio)) return null;
  return redondear1(Number(limpio));
}

export const textoCm = (cm: number) => redondear1(cm).toFixed(1).replace('.', ',');

// El % de grasa estimado (sin redondear). Supone medidas válidas (ver validarMedidas).
export function porcentajeGrasa(sexo: Sexo, alturaCm: number, m: MedidasCuerpo): number {
  if (sexo === 'hombre') {
    return 495 / (1.0324 - 0.19077 * Math.log10(m.cinturaCm - m.cuelloCm) + 0.15456 * Math.log10(alturaCm)) - 450;
  }
  const caderaCm = m.caderaCm ?? 0;
  return (
    495 / (1.29579 - 0.35004 * Math.log10(m.cinturaCm + caderaCm - m.cuelloCm) + 0.221 * Math.log10(alturaCm)) - 450
  );
}

export type ErroresMedidas = Partial<Record<keyof MedidasCuerpo | 'general', string>>;

// Medidas imposibles: fuera de rango humano, la cintura no más grande que el cuello, sin cadera en mujeres o
// un resultado que no puede ser (menos de 2 % o más de 70 %).
export function validarMedidas(sexo: Sexo, alturaCm: number, m: Partial<MedidasCuerpo>): ErroresMedidas {
  const errores: ErroresMedidas = {};
  const revisar = (campo: keyof MedidasCuerpo, nombre: string) => {
    const valor = m[campo];
    const { min, max } = LIMITES_MEDIDAS[campo];
    if (valor === undefined || !Number.isFinite(valor)) errores[campo] = `Escribí ${nombre} en cm.`;
    else if (valor < min || valor > max) errores[campo] = `Para ${nombre}, algo entre ${min} y ${max} cm.`;
  };
  revisar('cuelloCm', 'el cuello');
  revisar('cinturaCm', 'la cintura');
  if (sexo === 'mujer') revisar('caderaCm', 'la cadera');
  if (Object.keys(errores).length > 0) return errores;
  const medidas = m as MedidasCuerpo;
  if (medidas.cinturaCm <= medidas.cuelloCm) {
    return { cinturaCm: 'La cintura tiene que medir más que el cuello: revisá las dos.' };
  }
  const porcentaje = porcentajeGrasa(sexo, alturaCm, medidas);
  if (!Number.isFinite(porcentaje) || porcentaje < PORCENTAJE_POSIBLE.min || porcentaje > PORCENTAJE_POSIBLE.max) {
    return { general: 'Con estas medidas no da un resultado posible. Revisalas y medí de nuevo.' };
  }
  return {};
}

// El rango que se muestra: ±3 puntos alrededor del estimado (nunca menos de 2 %).
export function rangoGrasa(porcentaje: number): { desde: number; hasta: number } {
  const centro = Math.round(porcentaje);
  return { desde: Math.max(PORCENTAJE_POSIBLE.min, centro - MARGEN_PUNTOS), hasta: centro + MARGEN_PUNTOS };
}

// "16–22 %".
export function textoRango(porcentaje: number): string {
  const { desde, hasta } = rangoGrasa(porcentaje);
  return `${desde}–${hasta} %`;
}

export const ACLARACION_GRASA = 'Es una estimación con cinta métrica, no un estudio médico.';

export interface NuevaMedicion extends MedidasCuerpo {
  dia: string;
  medido: string;
  sexo: Sexo;
  alturaCm: number;
}

// Guarda una medición con su resultado. Una por día: si ese día ya había una, la reemplaza (con el mismo id).
export function anotarMedicion(mediciones: readonly MedicionCuerpo[], nueva: NuevaMedicion, id: string): MedicionCuerpo[] {
  const anterior = mediciones.find((m) => m.dia === nueva.dia);
  const medicion: MedicionCuerpo = {
    id: anterior?.id ?? id,
    dia: nueva.dia,
    medido: nueva.medido,
    sexo: nueva.sexo,
    alturaCm: nueva.alturaCm,
    cuelloCm: redondear1(nueva.cuelloCm),
    cinturaCm: redondear1(nueva.cinturaCm),
    ...(nueva.sexo === 'mujer' && nueva.caderaCm !== undefined && { caderaCm: redondear1(nueva.caderaCm) }),
    porcentaje: redondear1(porcentajeGrasa(nueva.sexo, nueva.alturaCm, nueva)),
  };
  return [...mediciones.filter((m) => m.dia !== nueva.dia), medicion].sort((a, b) => a.dia.localeCompare(b.dia));
}

export function borrarMedicion(mediciones: readonly MedicionCuerpo[], id: string): MedicionCuerpo[] {
  return mediciones.filter((m) => m.id !== id);
}

const enRango = (x: unknown, { min, max }: { min: number; max: number }) =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;

export function leerMedicionesGuardadas(datos: unknown): MedicionCuerpo[] {
  if (!Array.isArray(datos)) return [];
  const validas = datos.filter(
    (m): m is MedicionCuerpo =>
      !!m &&
      typeof m === 'object' &&
      typeof m.id === 'string' &&
      typeof m.dia === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(m.dia) &&
      typeof m.medido === 'string' &&
      !Number.isNaN(Date.parse(m.medido)) &&
      (m.sexo === 'hombre' || m.sexo === 'mujer') &&
      enRango(m.alturaCm, { min: 100, max: 250 }) &&
      enRango(m.cuelloCm, LIMITES_MEDIDAS.cuelloCm) &&
      enRango(m.cinturaCm, LIMITES_MEDIDAS.cinturaCm) &&
      (m.caderaCm === undefined || enRango(m.caderaCm, LIMITES_MEDIDAS.caderaCm)) &&
      enRango(m.porcentaje, PORCENTAJE_POSIBLE),
  );
  const porDia = new Map<string, MedicionCuerpo>();
  for (const m of validas) {
    const otra = porDia.get(m.dia);
    if (!otra || m.medido > otra.medido) porDia.set(m.dia, m);
  }
  return [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}
