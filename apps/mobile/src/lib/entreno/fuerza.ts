// Progreso de fuerza: el 1RM estimado (lo máximo para una repetición) con la fórmula de Epley, a partir de las
// series registradas. Es una estimación: sirve para ver la evolución, no para salir a probar el máximo.
// Funciones puras.
import { claveDia } from '../pasosManuales';
import type { SerieHecha, SesionGuardada } from './tipos';

// Epley (1985): 1RM = kg × (1 + reps / 30). Con muchas repeticiones se vuelve imprecisa: sólo hasta 12.
export const REPS_MAXIMAS_EPLEY = 12;

export function unoRM(kg: number, reps: number): number {
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

const redondear1 = (x: number) => Math.round(x * 10) / 10;

// El mejor 1RM estimado de unas series; null si ninguna sirve (sin peso o con más de 12 repeticiones).
export function mejorUnoRM(series: readonly SerieHecha[]): number | null {
  let mejor: number | null = null;
  for (const s of series) {
    if (s.kg === null || !(s.kg > 0) || !(s.reps >= 1) || s.reps > REPS_MAXIMAS_EPLEY) continue;
    const valor = unoRM(s.kg, s.reps);
    if (mejor === null || valor > mejor) mejor = valor;
  }
  return mejor === null ? null : redondear1(mejor);
}

export interface PuntoFuerza {
  dia: string; // 'AAAA-MM-DD'
  valor: number; // kg (1RM estimado), el mejor del día
}

// La evolución de un ejercicio: el mejor 1RM estimado de cada día que se hizo, del más viejo al más nuevo.
export function evolucionFuerza(historial: readonly SesionGuardada[], ejercicioId: string): PuntoFuerza[] {
  const porDia = new Map<string, number>();
  for (const sesion of historial) {
    const dia = claveDia(new Date(sesion.inicio));
    for (const e of sesion.ejercicios) {
      if (e.ejercicioId !== ejercicioId) continue;
      const valor = mejorUnoRM(e.series);
      if (valor !== null && valor > (porDia.get(dia) ?? 0)) porDia.set(dia, valor);
    }
  }
  return [...porDia.entries()].map(([dia, valor]) => ({ dia, valor })).sort((a, b) => a.dia.localeCompare(b.dia));
}

export interface MejoraFuerza {
  ejercicioId: string;
  antes: number; // mejor 1RM estimado en las 4 semanas anteriores
  ahora: number; // mejor de la semana
  porcentaje: number; // entero
}

const SEMANAS_ANTES = 4;
const MAXIMO_MEJORAS = 3;

// Los ejercicios que más mejoraron en la semana (`desde`–`hasta`) contra las 4 semanas anteriores, de más a
// menos (en %). Sólo los que mejoraron.
export function mejorasDeLaSemana(
  historial: readonly SesionGuardada[],
  desde: string,
  hasta: string,
  restarDias: (dia: string, dias: number) => string,
): MejoraFuerza[] {
  const inicioAntes = restarDias(desde, SEMANAS_ANTES * 7);
  const semana = new Map<string, number>();
  const antes = new Map<string, number>();
  for (const sesion of historial) {
    const dia = claveDia(new Date(sesion.inicio));
    const destino = dia >= desde && dia <= hasta ? semana : dia >= inicioAntes && dia < desde ? antes : null;
    if (!destino) continue;
    for (const e of sesion.ejercicios) {
      const valor = mejorUnoRM(e.series);
      if (valor !== null && valor > (destino.get(e.ejercicioId) ?? 0)) destino.set(e.ejercicioId, valor);
    }
  }
  const mejoras: MejoraFuerza[] = [];
  for (const [ejercicioId, ahora] of semana) {
    const previo = antes.get(ejercicioId);
    if (previo === undefined || ahora <= previo) continue;
    mejoras.push({ ejercicioId, antes: previo, ahora, porcentaje: Math.round(((ahora - previo) / previo) * 100) });
  }
  return mejoras
    .filter((m) => m.porcentaje >= 1)
    .sort((a, b) => b.porcentaje - a.porcentaje)
    .slice(0, MAXIMO_MEJORAS);
}

// Si la fuerza sube mientras la tendencia del peso baja o se mantiene: algo para destacar.
export function fuerzaConPesoEstable(mejoras: readonly MejoraFuerza[], cambioPesoKg: number | null): string | null {
  if (mejoras.length === 0 || cambioPesoKg === null || cambioPesoKg > 0.1) return null;
  return cambioPesoKg < -0.1
    ? 'Ganaste fuerza mientras tu peso bajaba: buena señal de que estás cuidando el músculo.'
    : 'Ganaste fuerza con el peso estable: buena señal de que el entrenamiento está rindiendo.';
}
