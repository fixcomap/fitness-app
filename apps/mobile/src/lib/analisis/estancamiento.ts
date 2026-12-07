// Estancamiento: si quiere bajar o subir y la tendencia del peso casi no se movió en 3 semanas, una
// sugerencia suave con dos opciones. Nada alarmante: es algo normal. Funciones puras.
import type { Objetivo } from '../calorias';
import { restarDias } from '../comida/diario';
import { formatearNumero } from '../formato';
import { tendenciaEn, tendenciaPeso, type RegistroPeso } from '../peso';

export const SEMANAS_ESTANCADO = 3;
// Menos que esto en 3 semanas es "casi no se movió" (y en la dirección buscada, no cuenta como avance).
export const CAMBIO_MINIMO_KG = 0.3;
const PESAJES_MINIMOS = 3; // dentro de las 3 semanas
export const AJUSTE_KCAL = 150;
export const PASOS_EXTRA = 2000;

export interface Estancamiento {
  texto: string;
  opciones: [string, string];
}

// `hasta`: el último día mirado (el domingo de la semana del resumen).
export function detectarEstancamiento(
  pesos: readonly RegistroPeso[],
  hasta: string,
  objetivo: Objetivo,
  pasosPromedio: number,
): Estancamiento | null {
  if (objetivo === 'mantener') return null;
  const desde = restarDias(hasta, SEMANAS_ESTANCADO * 7);
  const usados = pesos.filter((p) => p.dia <= hasta);
  const dentro = usados.filter((p) => p.dia > desde);
  if (dentro.length < PESAJES_MINIMOS || !usados.some((p) => p.dia <= desde)) return null;
  const puntos = tendenciaPeso(usados);
  const antes = tendenciaEn(puntos, desde);
  const ahora = tendenciaEn(puntos, hasta);
  if (antes === null || ahora === null) return null;
  const cambio = ahora - antes;
  const avanzo = objetivo === 'bajar' ? cambio <= -CAMBIO_MINIMO_KG : cambio >= CAMBIO_MINIMO_KG;
  if (avanzo || Math.abs(cambio) >= CAMBIO_MINIMO_KG) return null; // se movió (aunque sea para el otro lado)

  const texto =
    'Tu tendencia está parecida a la de hace 3 semanas. Pasa seguido y no es nada malo: el cuerpo se acomoda. ' +
    'Si querés darle un empujoncito, dos opciones:';
  if (objetivo === 'bajar') {
    return {
      texto,
      opciones: [
        `Comer unas ${AJUSTE_KCAL} kcal menos por día (un pan o una cucharada de aceite menos).`,
        `Sumar unos ${formatearNumero(PASOS_EXTRA)} pasos por día${pasosPromedio > 0 ? ` (ahora andás por ${formatearNumero(pasosPromedio)})` : ''}.`,
      ],
    };
  }
  return {
    texto,
    opciones: [
      `Comer unas ${AJUSTE_KCAL} kcal más por día (un yogur o un puñado de frutos secos).`,
      'Si estás caminando bastante más que antes, compensarlo con una colación extra.',
    ],
  };
}
