// Recomposición: si la cintura o la grasa estimada bajaron y el peso casi no cambió, puede ser que esté
// perdiendo grasa y ganando músculo a la vez. Se dice en tono neutro y aclarando que es una estimación.
// Funciones puras.
import { restarDias } from '../comida/diario';
import type { MedicionCuerpo } from '../grasaCorporal';
import { cambioTendencia, diasEntre, tendenciaPeso, type RegistroPeso } from '../peso';

export const DIAS_RECOMPOSICION = 42; // las últimas 6 semanas
const DIAS_ENTRE_MEDICIONES = 14;
const CINTURA_MINIMA_CM = 1; // lo que bajó la cintura para contarlo
const GRASA_MINIMA = 1; // puntos de % de grasa estimada
const PESO_ESTABLE_KG = 0.5; // "casi no cambió"

const coma = (x: number) => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',');

export interface Recomposicion {
  cinturaCm: number | null; // cuánto bajó (positivo), si bajó lo suficiente
  grasa: number | null; // puntos que bajó, si bajó lo suficiente
  texto: string;
}

export function detectarRecomposicion(
  mediciones: readonly MedicionCuerpo[],
  pesos: readonly RegistroPeso[],
  hasta: string,
): Recomposicion | null {
  const desde = restarDias(hasta, DIAS_RECOMPOSICION);
  const dentro = mediciones.filter((m) => m.dia >= desde && m.dia <= hasta).sort((a, b) => a.dia.localeCompare(b.dia));
  if (dentro.length < 2) return null;
  const primera = dentro[0];
  const ultima = dentro[dentro.length - 1];
  const dias = diasEntre(primera.dia, ultima.dia);
  if (dias < DIAS_ENTRE_MEDICIONES) return null;

  const cambioPeso = cambioTendencia(tendenciaPeso(pesos.filter((p) => p.dia <= ultima.dia)), ultima.dia, dias);
  if (cambioPeso === null || Math.abs(cambioPeso) >= PESO_ESTABLE_KG) return null;

  const bajoCintura = primera.cinturaCm - ultima.cinturaCm;
  const bajoGrasa = primera.porcentaje - ultima.porcentaje;
  const cinturaCm = bajoCintura >= CINTURA_MINIMA_CM ? Math.round(bajoCintura * 10) / 10 : null;
  const grasa = bajoGrasa >= GRASA_MINIMA ? Math.round(bajoGrasa * 10) / 10 : null;
  if (cinturaCm === null && grasa === null) return null;

  const que = [
    cinturaCm !== null ? `tu cintura bajó ${coma(cinturaCm)} cm` : null,
    grasa !== null ? `tu grasa estimada bajó ${coma(grasa)} puntos` : null,
  ]
    .filter(Boolean)
    .join(' y ');
  const texto =
    `En las últimas ${Math.round(dias / 7)} semanas ${que}, mientras tu peso casi no cambió. ` +
    'Puede ser recomposición: perder grasa y ganar músculo a la vez, algo que la balanza sola no muestra. ' +
    'Es una estimación: las medidas y la grasa calculada tienen su margen.';
  return { cinturaCm, grasa, texto };
}
