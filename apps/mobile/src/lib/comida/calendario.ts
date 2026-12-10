// El calendario de Comida: la grilla de un mes (de lunes a domingo) y qué días se pueden elegir. Funciones
// puras; los días son claveDia ("2026-11-30") y los meses "2026-11".
import { DIAS_GUARDADOS, restarDias, type RegistroComida } from './diario';

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const INICIALES_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

const dos = (n: number) => String(n).padStart(2, '0');

export function mesDe(dia: string): string {
  return dia.slice(0, 7);
}

// "2026-11" → "Noviembre 2026".
export function nombreMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} ${a}`;
}

// "2026-01" + 1 → "2026-02"; "2026-01" − 1 → "2025-12".
export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${dos((total % 12) + 1)}`;
}

// Las semanas del mes, de lunes a domingo; null en los huecos antes del 1 y después del último día.
export function grillaMes(mes: string): (string | null)[][] {
  const [a, m] = mes.split('-').map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const huecos = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
  const celdas: (string | null)[] = [
    ...Array<null>(huecos).fill(null),
    ...Array.from({ length: dias }, (_, i) => `${mes}-${dos(i + 1)}`),
  ];
  while (celdas.length % 7 !== 0) celdas.push(null);
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}

// El primer día que se puede elegir: lo que se guarda (hoy y los DIAS_GUARDADOS − 1 anteriores).
export function primerDiaElegible(hoy: string): string {
  return restarDias(hoy, DIAS_GUARDADOS - 1);
}

// Ni días futuros ni más viejos que `primerDia` (por defecto, lo que se guarda de comida).
export function diaElegible(dia: string, hoy: string, primerDia = primerDiaElegible(hoy)): boolean {
  return dia <= hoy && dia >= primerDia;
}

// Hasta qué meses se puede navegar con ‹ ›.
export function puedeIrAMes(mes: string, hoy: string, primerDia = primerDiaElegible(hoy)): boolean {
  return mes <= mesDe(hoy) && mes >= mesDe(primerDia);
}

// Los días que tienen algo cargado, para marcarlos con un punto.
export function diasConComidas(registros: readonly RegistroComida[]): Set<string> {
  return new Set(registros.map((r) => r.dia));
}
