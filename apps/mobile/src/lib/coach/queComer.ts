// El mensaje que Comida le deja escrito al coach para preguntarle qué comer con lo que queda del día. No se
// envía solo: queda en el campo de texto para que el usuario lo cambie o lo mande.
import type { ComidaPrincipal } from '../comida/reparto';
import { formatearNumero } from '../formato';

const ARTICULO: Record<ComidaPrincipal, string> = {
  desayuno: 'el desayuno',
  almuerzo: 'el almuerzo',
  merienda: 'la merienda',
  cena: 'la cena',
};

// "Para hoy me quedan unas 850 kcal y 60 g de proteína. ¿Qué podría comer en la cena?"
export function mensajeQueComer({
  kcal,
  proteinas,
  comida,
}: {
  kcal: number;
  proteinas: number; // g que faltan (0 o menos: ya se llegó)
  comida: ComidaPrincipal | null; // la próxima que falta; null si ya no falta ninguna
}): string {
  const prote = Math.round(proteinas);
  const queda = `unas ${formatearNumero(Math.round(kcal / 10) * 10)} kcal${prote > 0 ? ` y ${prote} g de proteína` : ''}`;
  const pregunta = comida ? `¿Qué podría comer en ${ARTICULO[comida]}?` : '¿Qué podría comer?';
  return `Para hoy me quedan ${queda}. ${pregunta}`;
}

