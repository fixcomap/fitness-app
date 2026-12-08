// Entrar con el código por mail (pantalla Entrar): lo que se puede decidir sin la pantalla, con tests.
// "Crear cuenta" e "Iniciar sesión" son el mismo flujo: si el email no tiene cuenta, la API la crea.
import { ErrorApi } from '../api';

export const SEGUNDOS_REENVIO = 60;
export const URL_PRIVACIDAD = 'https://fixcomap.com/unamas/privacidad/';
export const URL_TERMINOS = 'https://fixcomap.com/unamas/terminos/';
export const LARGO_CODIGO = 6;

export const MENSAJES_ENTRAR = {
  sinConexion: 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.',
  // Tope diario de mails o Resend sin cupo: siempre este mensaje, aunque la API no mande el suyo.
  sinMail: 'No pudimos mandarte el código ahora, probá en un rato.',
  muchosCodigos: 'Pediste muchos códigos. Esperá unos minutos y probá de nuevo.',
  apagadas: 'Las cuentas no están disponibles en este momento. Podés seguir usando la app sin cuenta.',
  generico: 'Algo falló. Probá de nuevo.',
};

// Un control rápido antes de mandar (el de verdad lo hace la API).
export function pareceEmail(texto: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(texto.trim());
}

export function limpiarEmail(texto: string): string {
  return texto.trim().toLowerCase();
}

// Solo números y hasta 6 (por si lo pega con espacios o con el texto del mail).
export function limpiarCodigo(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, LARGO_CODIGO);
}

// El nombre con el que la sesión aparece en la cuenta: sin datos del usuario, solo el tipo de celu.
export function nombreDelCelu(sistema: string): string | null {
  return sistema === 'ios' ? 'iPhone' : sistema === 'android' ? 'Android' : null;
}

const esConexion = (e: unknown) => e instanceof ErrorApi && (e.tipo === 'red' || e.tipo === 'tiempo');

// El error al pedir el código.
export function mensajeErrorCodigo(error: unknown): string {
  if (esConexion(error)) return MENSAJES_ENTRAR.sinConexion;
  if (!(error instanceof ErrorApi)) return MENSAJES_ENTRAR.generico;
  if (error.motivo === 'mails') return MENSAJES_ENTRAR.sinMail;
  if (error.motivo === 'codigos') return MENSAJES_ENTRAR.muchosCodigos;
  if (error.tipo === 'limite') return MENSAJES_ENTRAR.muchosCodigos;
  // 503 sin motivo: las cuentas están apagadas.
  if (error.tipo === 'no-disponible') return MENSAJES_ENTRAR.apagadas;
  if (error.tipo === 'pedido' && error.status === 400) return 'Ese email no es válido.';
  return MENSAJES_ENTRAR.generico;
}

// El error al entrar con el código: el de la API cuando trae motivo ("Te quedan 4 intentos.").
export function mensajeErrorEntrar(error: unknown): string {
  if (esConexion(error)) return MENSAJES_ENTRAR.sinConexion;
  if (!(error instanceof ErrorApi)) return MENSAJES_ENTRAR.generico;
  if (error.motivo) return error.message;
  if (error.tipo === 'limite') return 'Probaste muchas veces seguidas. Esperá un minuto y probá de nuevo.';
  if (error.tipo === 'no-disponible') return MENSAJES_ENTRAR.apagadas;
  return MENSAJES_ENTRAR.generico;
}

// Con el código agotado o vencido hay que pedir otro: la pantalla vuelve a ofrecer "Mandarme otro código".
export function hayQuePedirOtro(error: unknown): boolean {
  return error instanceof ErrorApi && (error.motivo === 'agotado' || error.motivo === 'vencido');
}

// El error al entrar con Google en la API (token rechazado, sin email verificado, Google apagado…).
export function mensajeErrorGoogle(error: unknown): string {
  if (esConexion(error)) return MENSAJES_ENTRAR.sinConexion;
  if (!(error instanceof ErrorApi)) return MENSAJES_ENTRAR.generico;
  if (error.motivo) return error.message;
  if (error.tipo === 'limite') return 'Probaste muchas veces seguidas. Esperá un minuto y probá de nuevo.';
  if (error.tipo === 'no-disponible') return MENSAJES_ENTRAR.apagadas;
  return MENSAJES_ENTRAR.generico;
}
