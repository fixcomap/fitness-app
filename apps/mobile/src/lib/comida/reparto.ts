// Lo que queda del día repartido entre las comidas que faltan: una guía de cuánto comer en cada una, no una
// regla. Funciones puras.
import { formatearNumero } from '../formato';
import type { Comida } from './diario';

export type ComidaPrincipal = Exclude<Comida, 'snacks'>;

// Qué parte del día suele llevar cada comida y hasta qué hora (exclusive) tiene sentido sugerirla. Los snacks
// no llevan parte: lo que se coma ahí descuenta de lo que queda.
export const REPARTO: Record<ComidaPrincipal, { parte: number; hasta: number }> = {
  desayuno: { parte: 0.25, hasta: 11 },
  almuerzo: { parte: 0.35, hasta: 15 },
  merienda: { parte: 0.15, hasta: 19 },
  cena: { parte: 0.25, hasta: 23 },
};
const PRINCIPALES = Object.keys(REPARTO) as ComidaPrincipal[];

// Las comidas que faltan: sin nada cargado y con la hora todavía a tiempo. Si una pasó sin cargar, se
// supone salteada (lo que queda se reparte entre las otras).
export function comidasQueFaltan(
  secciones: readonly { comida: Comida; registros: readonly unknown[] }[],
  ahora: Date,
): ComidaPrincipal[] {
  const hora = ahora.getHours();
  return PRINCIPALES.filter((comida) => {
    const seccion = secciones.find((s) => s.comida === comida);
    return (seccion?.registros.length ?? 0) === 0 && hora < REPARTO[comida].hasta;
  });
}

export interface PorcionDelDia {
  kcal: number; // redondeadas a 10
  proteinas: number; // g
}

// Lo que queda (kcal y proteína) repartido entre las que faltan, en proporción a su parte del día.
export function repartirLoQueQueda(
  queda: PorcionDelDia,
  faltan: readonly ComidaPrincipal[],
): Partial<Record<ComidaPrincipal, PorcionDelDia>> {
  const total = faltan.reduce((suma, c) => suma + REPARTO[c].parte, 0);
  if (total === 0 || queda.kcal <= 0) return {};
  const reparto: Partial<Record<ComidaPrincipal, PorcionDelDia>> = {};
  for (const comida of faltan) {
    const fraccion = REPARTO[comida].parte / total;
    reparto[comida] = {
      kcal: Math.round((queda.kcal * fraccion) / 10) * 10,
      proteinas: Math.round(Math.max(0, queda.proteinas) * fraccion),
    };
  }
  return reparto;
}

// "≈ 650 kcal · 40 g prot" (sin proteína si ya se llegó).
export function textoPorcion({ kcal, proteinas }: PorcionDelDia): string {
  return `≈ ${formatearNumero(kcal)} kcal${proteinas > 0 ? ` · ${proteinas} g prot` : ''}`;
}

// Cuando ya se pasó lo del día: sin retar ni colores de alarma.
export function textoDiaPasado(esHoy: boolean): string {
  return esHoy ? 'Hoy fue un día más pesado, mañana se equilibra' : 'Ese día fue más pesado';
}
