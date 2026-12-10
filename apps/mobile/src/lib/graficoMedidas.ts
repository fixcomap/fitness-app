// Cuentas de los gráficos de cintura y grasa corporal que van debajo del peso, con el mismo rango de días:
// qué mediciones entran, la escala y cuánto cambió la cintura. Funciones puras.
import type { MedicionCuerpo } from './grasaCorporal';
import { pasoMarcas, type EscalaGrafico } from './graficoPeso';

// 'fuerza': el 1RM estimado de un ejercicio (pantalla del ejercicio), con el mismo gráfico.
export type SerieMedida = 'cintura' | 'grasa' | 'fuerza';

export interface PuntoMedida {
  dia: string;
  valor: number; // cm o %
  margen: number; // ± (sólo la grasa, que es una estimación; la cintura se mide: 0)
}

// Como mínimo 4 cm o 4 puntos de alto, así un milímetro no parece un cambio.
const ALTO_MINIMO: Record<SerieMedida, number> = { cintura: 4, grasa: 4, fuerza: 5 };

export function puntosMedida(mediciones: readonly MedicionCuerpo[], serie: SerieMedida): PuntoMedida[] {
  return mediciones.map((m) =>
    serie === 'cintura'
      ? { dia: m.dia, valor: m.cinturaCm, margen: 0 }
      : { dia: m.dia, valor: m.porcentaje, margen: m.margen },
  );
}

export function puntosEntre(puntos: readonly PuntoMedida[], desde: string, hoy: string): PuntoMedida[] {
  return puntos.filter((p) => p.dia >= desde && p.dia <= hoy);
}

// La escala (con el mismo formato que la del peso: minKg/maxKg son cm o %); entra el rango de la grasa entero.
// null si no hay mediciones entre esos días.
export function escalaMedida(
  puntos: readonly PuntoMedida[],
  serie: SerieMedida,
  desde: string,
  hoy: string,
): EscalaGrafico | null {
  const dentro = puntosEntre(puntos, desde, hoy);
  if (dentro.length === 0) return null;
  let bajo = Math.max(0, Math.min(...dentro.map((p) => p.valor - p.margen)));
  let alto = Math.max(...dentro.map((p) => p.valor + p.margen));
  if (alto - bajo < ALTO_MINIMO[serie]) {
    const medio = (alto + bajo) / 2;
    bajo = Math.max(0, medio - ALTO_MINIMO[serie] / 2);
    alto = bajo + ALTO_MINIMO[serie];
  }
  const paso = pasoMarcas(alto - bajo);
  const minKg = Math.floor(bajo / paso) * paso;
  const maxKg = Math.ceil(alto / paso) * paso;
  const marcas: number[] = [];
  for (let v = minKg; v <= maxKg + 1e-9; v += paso) marcas.push(Math.round(v * 10) / 10);
  return { desde, hasta: hoy, minKg, maxKg, marcas };
}

// Cuánto cambió la cintura entre la primera y la última medición de esos días; null si hay menos de dos.
// (A la grasa no se le muestra el cambio: uno o dos puntos están dentro del margen de la estimación.)
export function cambioCintura(mediciones: readonly MedicionCuerpo[], desde: string, hoy: string): number | null {
  const dentro = mediciones.filter((m) => m.dia >= desde && m.dia <= hoy);
  if (dentro.length < 2) return null;
  return Math.round((dentro[dentro.length - 1].cinturaCm - dentro[0].cinturaCm) * 10) / 10;
}

// "−2,0 cm", "+0,5 cm" o "sin cambios": sin juicio.
export function textoCambioCm(cm: number): string {
  if (Math.abs(cm) < 0.05) return 'sin cambios';
  return `${cm < 0 ? '−' : '+'}${Math.abs(cm).toFixed(1).replace('.', ',')} cm`;
}
