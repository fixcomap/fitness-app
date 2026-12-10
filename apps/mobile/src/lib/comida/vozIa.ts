// Comida por voz (POST /comida/texto): el usuario dicta con el botón del micrófono (ver dictado) o, si este build
// no lo tiene o no dio el permiso, con el del teclado. La IA lo interpreta como a la foto y el resultado se revisa
// igual, con la misma pantalla de "Lo que encontré".
import { ErrorApi } from '../api';

export const LARGO_DICHO = 500; // el máximo que acepta la API

// Lo dictado, limpio: sin espacios de más ni saltos de línea. null si queda vacío.
export function limpiarDicho(texto: string): string | null {
  const limpio = texto.replace(/\s+/g, ' ').trim().slice(0, LARGO_DICHO);
  return limpio ? limpio : null;
}

export const SIN_COMIDA_DICHA = 'No encontré comida en lo que dijiste. Probá nombrar qué comiste y cuánto.';
const PROBA_DE_NUEVO = 'No pudimos entender lo que comiste. Revisá tu conexión y probá de nuevo.';
const FALLO = 'No pudimos entender lo que comiste. Probá de nuevo en un momento.';

// Qué mostrar si falla el pedido. reintentar: si tiene sentido mandar lo mismo de nuevo.
export function errorDicho(error: unknown): { mensaje: string; reintentar: boolean } {
  if (!(error instanceof ErrorApi)) return { mensaje: FALLO, reintentar: true };
  switch (error.tipo) {
    case 'limite': // 429: comparte el límite de la foto ("Llegaste al límite de 10 fotos por hoy…")
    case 'no-disponible':
    case 'sin-url':
      return { mensaje: error.message, reintentar: false };
    case 'red':
    case 'tiempo':
      return { mensaje: PROBA_DE_NUEVO, reintentar: true };
    case 'pedido':
      return { mensaje: error.status === 422 ? error.message : SIN_COMIDA_DICHA, reintentar: false };
    default:
      return { mensaje: FALLO, reintentar: true };
  }
}

export const AYUDA_VOZ =
  'Tocá el micrófono del teclado y decí qué comiste y cuánto. Por ejemplo: "dos empanadas de carne y una manzana".';
export const AYUDA_VOZ_BOTON =
  'Tocá el micrófono y decí qué comiste y cuánto. Por ejemplo: "dos empanadas de carne y una manzana". Después lo podés corregir.';
