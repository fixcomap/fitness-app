// Estimación de grasa corporal: combina la fórmula de la Marina de EE. UU. (cinta métrica, versión en cm) con
// la de Deurenberg (IMC y edad), en un promedio ponderado por lo precisa que es cada una. Es una estimación, no
// un estudio médico: se muestra el valor central aproximado y un rango probable, sin etiquetas.
// Todo lo de este archivo son funciones puras; el guardado está en almacenamiento.ts.
//
// Referencia: J. A. Hodgdon y M. B. Beckett, "Prediction of percent body fat for U.S. Navy men from body
// circumferences and height", Naval Health Research Center, informe 84-11 (1984),
// https://apps.dtic.mil/sti/pdfs/ADA143890.pdf (y el informe 84-29 para mujeres). Las constantes en cm son la
// conversión de uso común (ver Topend Sports, https://www.topendsports.com/testing/bodyfat-girths.htm, y
// LibreTexts, Physiology Labs, 3.2.04); el test la compara con la versión original en pulgadas.
//   Hombres: 495 / (1,0324 − 0,19077 × log10(cintura − cuello) + 0,15456 × log10(altura)) − 450
//   Mujeres: 495 / (1,29579 − 0,35004 × log10(cintura + cadera − cuello) + 0,22100 × log10(altura)) − 450
// Error estándar de la estimación (SEE) contra pesaje hidrostático: 3,52 puntos en hombres (informe 84-11) y
// ~4,0 en mujeres (informe 84-29, ADA146456: 4,04 en la muestra de la Marina).
//
// Deurenberg, Weststrate y Seidell, "Body mass index as a measure of body fatness: age- and sex-specific
// prediction formulas", British Journal of Nutrition 65 (1991): 105–114, https://pubmed.ncbi.nlm.nih.gov/2043597/
// Fórmula para adultos (mayores de 15 años, como todos los usuarios de la app):
//   1,20 × IMC + 0,23 × edad − 10,8 × sexo − 5,4   (sexo: 1 hombre, 0 mujer), con SEE 4,1 puntos.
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
  edad?: number; // la del perfil al medir (para Deurenberg)
  pesoKg?: number; // la tendencia del peso al medir, o el del perfil (para Deurenberg)
  porcentaje: number; // estimado (combinado), con un decimal
  margen: number; // ± puntos del rango probable, con un decimal
  modificado?: string; // ISO: la última vez que se cambió (para juntar la copia en la nube)
}

// Datos del perfil (y el peso) que usa la fórmula de Deurenberg.
export interface DatosPersona {
  sexo: Sexo;
  alturaCm: number;
  edad: number;
  pesoKg: number;
}

// Lo que puede medir un adulto (cm). Afuera de esto, es un error de tipeo o de unidad.
export const LIMITES_MEDIDAS = {
  cuelloCm: { min: 20, max: 70 },
  cinturaCm: { min: 40, max: 200 },
  caderaCm: { min: 50, max: 200 },
} as const;

// Un resultado fuera de esto no es posible: algo se midió mal.
const PORCENTAJE_POSIBLE = { min: 2, max: 70 };

// Errores estándar (puntos de % de grasa) de cada fórmula, de los estudios citados arriba.
export const ERROR_MARINA: Record<Sexo, number> = { hombre: 3.52, mujer: 4.04 };
export const ERROR_DEURENBERG = 4.1;
// Los errores de las dos fórmulas no son independientes (las dos miden el cuerpo desde afuera y se equivocan
// parecido con la misma contextura): se supone una correlación de 0,5, así el combinado no promete de más.
const CORRELACION_ERRORES = 0.5;
// Con la Marina sola el rango era de ±3 puntos: el combinado lo achica en proporción a su error, nunca por
// debajo de ±2,5.
export const MARGEN_MARINA = 3;
export const MARGEN_MINIMO = 2.5;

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

// Deurenberg (adultos): con el IMC, la edad y el sexo.
export function porcentajeDeurenberg({ sexo, alturaCm, edad, pesoKg }: DatosPersona): number {
  const imc = pesoKg / (alturaCm / 100) ** 2;
  return 1.2 * imc + 0.23 * edad - 10.8 * (sexo === 'hombre' ? 1 : 0) - 5.4;
}

export interface EstimacionGrasa {
  porcentaje: number; // combinado
  margen: number; // ± puntos
  marina: number;
  deurenberg: number;
}

// Promedio ponderado por la inversa de la varianza de cada fórmula. El margen sale del error del combinado
// (con errores correlacionados) en proporción al de la Marina sola, con un mínimo de ±2,5. Si las dos
// fórmulas no coinciden (por ejemplo, alguien musculoso, con IMC alto y cintura chica), el rango se abre hasta
// cubrir las dos: mejor honesto que angosto.
export function estimarGrasa(persona: DatosPersona, m: MedidasCuerpo): EstimacionGrasa {
  const marina = porcentajeGrasa(persona.sexo, persona.alturaCm, m);
  const deurenberg = porcentajeDeurenberg(persona);
  const a = ERROR_MARINA[persona.sexo];
  const b = ERROR_DEURENBERG;
  const pesoMarina = b ** 2 / (a ** 2 + b ** 2);
  const pesoDeurenberg = 1 - pesoMarina;
  const porcentaje = pesoMarina * marina + pesoDeurenberg * deurenberg;
  const errorCombinado = Math.sqrt(
    pesoMarina ** 2 * a ** 2 + pesoDeurenberg ** 2 * b ** 2 + 2 * pesoMarina * pesoDeurenberg * CORRELACION_ERRORES * a * b,
  );
  const hastaLaMasLejana = Math.max(Math.abs(porcentaje - marina), Math.abs(porcentaje - deurenberg));
  const margen = Math.max(MARGEN_MINIMO, (MARGEN_MARINA * errorCombinado) / a, hastaLaMasLejana);
  return { porcentaje, margen, marina, deurenberg };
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

// El rango probable: el estimado ± el margen, en números enteros (nunca menos de 2 %).
export function rangoGrasa(porcentaje: number, margen: number): { desde: number; hasta: number } {
  return {
    desde: Math.max(PORCENTAJE_POSIBLE.min, Math.round(porcentaje - margen)),
    hasta: Math.round(porcentaje + margen),
  };
}

// "≈ 16 %": el valor central, grande.
export const textoAproximado = (porcentaje: number) => `≈ ${Math.round(porcentaje)} %`;

// "probablemente entre 13 y 19 %": debajo, chico.
export function textoProbable(porcentaje: number, margen: number): string {
  const { desde, hasta } = rangoGrasa(porcentaje, margen);
  return `probablemente entre ${desde} y ${hasta} %`;
}

export const ACLARACION_GRASA = 'Es una estimación con cinta métrica, no un estudio médico.';

// Dónde medir, con el número que tiene en la ilustración. La cadera, sólo en mujeres.
export interface PuntoMedida {
  numero: number;
  campo: keyof MedidasCuerpo;
  nombre: string;
  donde: string;
}

export function puntosDeMedida(sexo: Sexo): PuntoMedida[] {
  const puntos: PuntoMedida[] = [
    { numero: 1, campo: 'cuelloCm', nombre: 'Cuello', donde: 'Justo debajo de la nuez.' },
    {
      numero: 2,
      campo: 'cinturaCm',
      nombre: 'Cintura',
      donde: sexo === 'hombre' ? 'A la altura del ombligo.' : 'En la parte más angosta, entre las costillas y el ombligo.',
    },
  ];
  if (sexo === 'mujer') {
    puntos.push({ numero: 3, campo: 'caderaCm', nombre: 'Cadera', donde: 'En la parte más ancha de la cola.' });
  }
  return puntos;
}

export const CONSEJOS_MEDIR: readonly string[] = [
  'A la mañana, antes de comer.',
  'Relajado, parado derecho y sin meter panza.',
  'La cinta firme, sin apretar la piel, y paralela al piso.',
  'Medí dos veces cada lugar: si no coinciden, una tercera.',
];

export interface NuevaMedicion extends MedidasCuerpo, DatosPersona {
  dia: string;
  medido: string;
}

// Guarda una medición con su resultado. Una por día: si ese día ya había una, la reemplaza (con el mismo id).
export function anotarMedicion(mediciones: readonly MedicionCuerpo[], nueva: NuevaMedicion, id: string): MedicionCuerpo[] {
  const anterior = mediciones.find((m) => m.dia === nueva.dia);
  const { porcentaje, margen } = estimarGrasa(nueva, nueva);
  const medicion: MedicionCuerpo = {
    id: anterior?.id ?? id,
    dia: nueva.dia,
    medido: nueva.medido,
    sexo: nueva.sexo,
    alturaCm: nueva.alturaCm,
    edad: nueva.edad,
    pesoKg: Math.round(nueva.pesoKg * 10) / 10,
    cuelloCm: redondear1(nueva.cuelloCm),
    cinturaCm: redondear1(nueva.cinturaCm),
    ...(nueva.sexo === 'mujer' && nueva.caderaCm !== undefined && { caderaCm: redondear1(nueva.caderaCm) }),
    porcentaje: redondear1(porcentaje),
    margen: redondear1(margen),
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
      (m.edad === undefined || enRango(m.edad, { min: 10, max: 120 })) &&
      (m.pesoKg === undefined || enRango(m.pesoKg, { min: 20, max: 400 })) &&
      (m.margen === undefined || enRango(m.margen, { min: MARGEN_MINIMO, max: 40 })) &&
      enRango(m.porcentaje, PORCENTAJE_POSIBLE),
  );
  const porDia = new Map<string, MedicionCuerpo>();
  for (const m of validas) {
    const otra = porDia.get(m.dia);
    // Las de antes de combinar con Deurenberg no tienen margen: eran de la Marina sola, ±3.
    if (!otra || m.medido > otra.medido) porDia.set(m.dia, { ...m, margen: m.margen ?? MARGEN_MARINA });
  }
  return [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}
