// Deslizar entre días en Comida: cuándo se toma el gesto y a qué día lleva. Funciones puras.
import { restarDias } from './diario';

// Los toques que empiezan cerca de un borde son del "atrás" de Android e iOS.
export const BORDE_PX = 30;
// Desde cuánto movimiento horizontal se toma el gesto (antes, puede ser un toque o el scroll).
export const MINIMO_PX = 20;
// Claramente horizontal: lo horizontal tiene que ser al menos esto por lo vertical.
export const PROPORCION_HORIZONTAL = 2;
// Al soltar, cambia de día si se deslizó esto o se soltó rápido.
export const CAMBIO_PX = 60;
export const VELOCIDAD_CAMBIO = 0.5; // px/ms

// x0: dónde empezó el toque (en la pantalla); dx, dy: cuánto se movió.
export function tomarGestoDia(x0: number, ancho: number, dx: number, dy: number): boolean {
  if (x0 < BORDE_PX || x0 > ancho - BORDE_PX) return false;
  return Math.abs(dx) > MINIMO_PX && Math.abs(dx) >= PROPORCION_HORIZONTAL * Math.abs(dy);
}

// Hacia la derecha, el día anterior; hacia la izquierda, el siguiente, sin pasar de hoy. vx en px/ms.
export function diaTrasGesto(dia: string, hoy: string, dx: number, vx: number): string {
  const aDerecha = dx > CAMBIO_PX || (dx > 0 && vx > VELOCIDAD_CAMBIO);
  const aIzquierda = dx < -CAMBIO_PX || (dx < 0 && vx < -VELOCIDAD_CAMBIO);
  if (aDerecha) return restarDias(dia, 1);
  if (aIzquierda && dia < hoy) return restarDias(dia, -1);
  return dia;
}

// Un punto del toque: dónde (en la pantalla) y cuándo (ms).
export interface PuntoToque {
  x: number;
  y: number;
  t: number;
}

// Al soltar: el día al que lleva un toque que empezó en `inicio` y terminó en `fin`. Se decide con el
// recorrido entero (no se le pide el toque al ScrollView, que no lo suelta una vez que scrolleó).
export function diaAlSoltar(dia: string, hoy: string, inicio: PuntoToque, fin: PuntoToque, ancho: number): string {
  const dx = fin.x - inicio.x;
  const dy = fin.y - inicio.y;
  if (!tomarGestoDia(inicio.x, ancho, dx, dy)) return dia;
  return diaTrasGesto(dia, hoy, dx, dx / Math.max(1, fin.t - inicio.t));
}
