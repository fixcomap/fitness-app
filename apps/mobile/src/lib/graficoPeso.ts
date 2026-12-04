// Cuentas del gráfico de peso (puntos del peso real y línea de la tendencia): qué días entran según el
// rango, los kg de arriba y de abajo, las marcas del eje y dónde va cada punto. Funciones puras.
import { diasEntre, tendenciaEn, type PuntoPeso } from './peso';

export type RangoGrafico = '1m' | '3m' | 'todo';

export const RANGOS_GRAFICO: readonly { id: RangoGrafico; texto: string; dias: number | null }[] = [
  { id: '1m', texto: '1 mes', dias: 30 },
  { id: '3m', texto: '3 meses', dias: 91 },
  { id: 'todo', texto: 'Todo', dias: null },
];

// Como mínimo se muestra una semana, así un solo peso no queda pegado a los bordes.
const DIAS_MINIMOS = 7;
// Como mínimo 2 kg de alto: si no, una diferencia de 200 g parece una montaña.
const KG_MINIMOS = 2;

export interface EscalaGrafico {
  desde: string; // 'AAAA-MM-DD', a la izquierda
  hasta: string; // a la derecha (hoy)
  minKg: number;
  maxKg: number;
  marcas: number[]; // kg con línea y número en el eje, de abajo hacia arriba
}

export function restarDiasA(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10);
}

// El día del borde izquierdo. En "Todo", el primer peso, o `inicio` si es anterior: así el gráfico del peso y
// los de las medidas, que se ven juntos, arrancan el mismo día.
export function desdeDelRango(
  puntos: readonly { dia: string }[],
  rango: RangoGrafico,
  hoy: string,
  inicio?: string,
): string {
  const { dias } = RANGOS_GRAFICO.find((r) => r.id === rango)!;
  const primero = [puntos[0]?.dia, inicio].filter((d): d is string => !!d).sort()[0];
  const desde = dias === null ? (primero ?? hoy) : restarDiasA(hoy, dias);
  return diasEntre(desde, hoy) < DIAS_MINIMOS ? restarDiasA(hoy, DIAS_MINIMOS) : desde;
}

// Los pesos que entran en el rango.
export function puntosDelRango(
  puntos: readonly PuntoPeso[],
  rango: RangoGrafico,
  hoy: string,
  inicio?: string,
): PuntoPeso[] {
  const desde = desdeDelRango(puntos, rango, hoy, inicio);
  return puntos.filter((p) => p.dia >= desde && p.dia <= hoy);
}

// La línea de la tendencia en el rango: si hay pesos de antes, arranca en el borde izquierdo (interpolada), así
// no empieza en el aire; y sigue hasta hoy.
export function lineaTendencia(puntos: readonly PuntoPeso[], rango: RangoGrafico, hoy: string, inicio?: string) {
  const desde = desdeDelRango(puntos, rango, hoy, inicio);
  const dentro = puntosDelRango(puntos, rango, hoy, inicio).map((p) => ({ dia: p.dia, kg: p.tendencia }));
  if (dentro.length === 0) return [];
  const enElBorde = tendenciaEn(puntos, desde);
  const linea = enElBorde !== null && dentro[0].dia > desde ? [{ dia: desde, kg: enElBorde }, ...dentro] : dentro;
  const ultimo = linea[linea.length - 1];
  return ultimo.dia < hoy ? [...linea, { dia: hoy, kg: ultimo.kg }] : linea;
}

// Cada cuántos kg va una marca: que queden entre 3 y 6.
export function pasoMarcas(alto: number): number {
  for (const paso of [0.5, 1, 2, 5, 10, 20]) if (alto / paso <= 5) return paso;
  return 50;
}

// La escala del gráfico: null si no hay pesos en el rango.
export function escalaGrafico(
  puntos: readonly PuntoPeso[],
  rango: RangoGrafico,
  hoy: string,
  inicio?: string,
): EscalaGrafico | null {
  const dentro = puntosDelRango(puntos, rango, hoy, inicio);
  if (dentro.length === 0) return null;
  const valores = [...dentro.map((p) => p.kg), ...lineaTendencia(puntos, rango, hoy, inicio).map((p) => p.kg)];
  let bajo = Math.min(...valores);
  let alto = Math.max(...valores);
  if (alto - bajo < KG_MINIMOS) {
    const medio = (alto + bajo) / 2;
    bajo = medio - KG_MINIMOS / 2;
    alto = medio + KG_MINIMOS / 2;
  }
  const paso = pasoMarcas(alto - bajo);
  const minKg = Math.floor(bajo / paso) * paso;
  const maxKg = Math.ceil(alto / paso) * paso;
  const marcas: number[] = [];
  for (let kg = minKg; kg <= maxKg + 1e-9; kg += paso) marcas.push(Math.round(kg * 10) / 10);
  return { desde: desdeDelRango(puntos, rango, hoy, inicio), hasta: hoy, minKg, maxKg, marcas };
}

// Dónde va un punto en un gráfico de ancho × alto (y crece hacia abajo).
export function posicionEn(escala: EscalaGrafico, ancho: number, alto: number, dia: string, kg: number) {
  const dias = Math.max(1, diasEntre(escala.desde, escala.hasta));
  return {
    x: (diasEntre(escala.desde, dia) / dias) * ancho,
    y: alto - ((kg - escala.minKg) / (escala.maxKg - escala.minKg)) * alto,
  };
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// '2026-12-03' → '3 dic'.
export function fechaCorta(dia: string): string {
  const [, m, d] = dia.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
}
