// Cruce entreno y comida: la proteína de los días con entreno contra la de los días sin entreno. Si en los de
// entreno es bastante menor, una idea concreta con alimentos que ya come (o caseros). Funciones puras.
import type { Alimento } from '../comida/alimentos';
import { restarDias, type RegistroComida } from '../comida/diario';
import { textoCantidad } from '../comida/porciones';
import { sugerirPara } from '../comida/sugerencias';
import type { SesionGuardada } from '../entreno/tipos';
import { comidasPorDia, diaDeSesion } from './semana';

export const DIAS_CRUCE = 14; // dos semanas, para tener varios días de cada lado
const DIAS_MINIMOS_POR_LADO = 2;
// "Bastante menor": al menos 15 g y un 15 % menos que los días sin entreno.
const DIFERENCIA_MINIMA_G = 15;
const DIFERENCIA_MINIMA_PROPORCION = 0.15;
const KCAL_PARA_IDEAS = 400; // una colación o un agregado, no una comida entera

export interface CruceProteina {
  conEntreno: number; // g promedio
  sinEntreno: number;
  texto: string;
  ideas: string[]; // "Atún al natural (1 lata, 31 g)"
}

export function cruzarEntrenoYProteina(
  hasta: string,
  diario: readonly RegistroComida[],
  sesiones: readonly SesionGuardada[],
  alimentos: { favoritos: readonly Alimento[]; recientes: readonly Alimento[] },
): CruceProteina | null {
  const dias = Array.from({ length: DIAS_CRUCE }, (_, i) => restarDias(hasta, i));
  const entreno = new Set(sesiones.map(diaDeSesion));
  const conComidas = comidasPorDia(diario, dias);
  const con = conComidas.filter((d) => entreno.has(d.dia));
  const sin = conComidas.filter((d) => !entreno.has(d.dia));
  if (con.length < DIAS_MINIMOS_POR_LADO || sin.length < DIAS_MINIMOS_POR_LADO) return null;
  const promedio = (l: typeof con) => Math.round(l.reduce((s, d) => s + d.proteinas, 0) / l.length);
  const conEntreno = promedio(con);
  const sinEntreno = promedio(sin);
  const diferencia = sinEntreno - conEntreno;
  if (diferencia < DIFERENCIA_MINIMA_G || diferencia < sinEntreno * DIFERENCIA_MINIMA_PROPORCION) return null;

  const ideas = sugerirPara('proteinas', KCAL_PARA_IDEAS, alimentos)
    .slice(0, 2)
    .map((s) => `${s.alimento.nombre} (${textoCantidad(s.alimento, s.cantidad)}, ${s.gramosMacro} g)`);
  const texto =
    `En las últimas dos semanas, los días que entrenaste comiste unos ${conEntreno} g de proteína, ` +
    `${diferencia} g menos que los días sin entreno. Justo esos días le vienen bien al músculo.` +
    (ideas.length > 0 ? ' Una idea para sumar después de entrenar:' : '');
  return { conEntreno, sinEntreno, texto, ideas };
}
