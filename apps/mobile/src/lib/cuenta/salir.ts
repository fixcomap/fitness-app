// Cerrar sesión y borrar la cuenta: el orden de los pasos y los mensajes, sin pantalla (con tests).
import { ErrorApi } from '../api';

// ── Cerrar sesión ──

export interface PasosCerrarSesion {
  cerrarEnServidor: () => Promise<void>;
  olvidarEnCelu: () => Promise<void>;
}

// En este celu se cierra siempre, aunque el servidor no responda: el token se borra del celu y no se puede
// volver a usar desde acá (en el servidor vence solo). Los datos del celu quedan. Devuelve si el servidor
// también la cerró.
export async function cerrarSesion({ cerrarEnServidor, olvidarEnCelu }: PasosCerrarSesion): Promise<boolean> {
  let enServidor = true;
  try {
    await cerrarEnServidor();
  } catch (e) {
    // 401: ya estaba cerrada o vencida, que es lo mismo.
    enServidor = e instanceof ErrorApi && e.tipo === 'sesion';
  }
  await olvidarEnCelu();
  return enServidor;
}

// ── Borrar cuenta ──

export interface PasosBorrarCuenta {
  borrarUsuario: () => Promise<void>; // DELETE /usuario: el uso diario de este dispositivo
  borrarCuenta: () => Promise<void>; // DELETE /cuenta: la cuenta y todo lo suyo en el servidor
  borrarEnCelu: () => Promise<void>; // todo lo del celu, la sesión incluida
}

// Primero DELETE /usuario (se puede repetir sin problema), después DELETE /cuenta y recién con las dos bien,
// todo lo del celu. Si algo falla no se borra nada del celu y se puede volver a intentar con la misma sesión.
// Al revés no: con la cuenta borrada, la sesión ya no sirve para reintentar lo que faltara.
export async function borrarCuentaYDatos({ borrarUsuario, borrarCuenta, borrarEnCelu }: PasosBorrarCuenta): Promise<void> {
  await borrarUsuario();
  await borrarCuenta();
  await borrarEnCelu();
}

export function mensajeErrorBorrarCuenta(error: unknown): string {
  if (error instanceof ErrorApi && (error.tipo === 'red' || error.tipo === 'tiempo')) {
    return 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo. Tu cuenta no se borró.';
  }
  if (error instanceof ErrorApi && error.tipo === 'sesion') {
    return 'Tu sesión venció. Volvé a entrar con tu email para borrar la cuenta. Tu cuenta no se borró.';
  }
  return 'No pudimos borrar tu cuenta. Probá de nuevo en un rato. Tu cuenta no se borró.';
}

export function mensajeErrorCuenta(error: unknown): string {
  if (error instanceof ErrorApi && (error.tipo === 'red' || error.tipo === 'tiempo')) {
    return 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.';
  }
  return 'Algo falló. Probá de nuevo en un rato.';
}

// La sesión venció o la cuenta ya no existe: hay que olvidarla en el celu (los datos quedan).
export function esSesionVencida(error: unknown): boolean {
  return error instanceof ErrorApi && error.tipo === 'sesion';
}

const NOMBRES_METODOS: Record<string, string> = { email: 'Código por mail', google: 'Google', apple: 'Apple' };

export function textoMetodos(metodos: readonly string[]): string {
  return metodos.map((m) => NOMBRES_METODOS[m] ?? m).join(', ');
}

export function textoSesiones(n: number): string {
  return n === 1 ? 'Sesión iniciada solo en este celu.' : `Sesión iniciada en ${n} celus.`;
}
