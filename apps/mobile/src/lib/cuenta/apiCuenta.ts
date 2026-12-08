// Las rutas de la cuenta en la API propia (apps/api/src/rutasCuentas.js). Las respuestas se leen con funciones
// puras: una respuesta rara es un error 'respuesta', nunca una sesión a medias.
import { crearEnvio, ErrorApi, type OpcionesCliente } from '../api';
import { leerSesionGuardada, type Sesion } from './sesion';

export interface Entrada {
  sesion: Sesion;
  nueva: boolean; // la cuenta se creó recién
}

export interface DatosCuenta {
  id: string;
  email: string | null;
  creada: string;
  metodos: string[]; // 'email', 'google', 'apple'
  sesiones: number; // sesiones abiertas (celus)
}

// GET /auth/metodos: cómo se puede entrar. google: el client ID web para pedirle el ID token a Google, o null
// si la API no tiene Google configurado (la app no muestra el botón).
export interface Metodos {
  email: boolean;
  google: { clienteWeb: string } | null;
}

export interface ClienteCuenta {
  metodos: (senal?: AbortSignal) => Promise<Metodos>;
  entrarConGoogle: (idToken: string, nombreCelu: string | null, senal?: AbortSignal) => Promise<Entrada>;
  pedirCodigo: (email: string, senal?: AbortSignal) => Promise<void>;
  entrar: (email: string, codigo: string, nombreCelu: string | null, senal?: AbortSignal) => Promise<Entrada>;
  verCuenta: (senal?: AbortSignal) => Promise<DatosCuenta>;
  cerrarSesion: (senal?: AbortSignal) => Promise<void>;
  cerrarSesionEnTodos: (senal?: AbortSignal) => Promise<number>;
  borrarCuenta: (senal?: AbortSignal) => Promise<void>;
}

const MAL_RESPONDIDO = 'No entendimos la respuesta del servidor. Probá de nuevo.';
const malRespondido = () => new ErrorApi('respuesta', MAL_RESPONDIDO, 200);
const objeto = (x: unknown): Record<string, unknown> | null =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

// POST /auth/email/entrar → { sesion, vence, cuenta: { id, email, nueva } }
export function leerEntrada(x: unknown): Entrada | null {
  const r = objeto(x);
  const cuenta = objeto(r?.cuenta);
  if (!r || !cuenta) return null;
  const sesion = leerSesionGuardada(
    JSON.stringify({ token: r.sesion, vence: r.vence, cuenta: { id: cuenta.id, email: cuenta.email ?? null } }),
  );
  if (!sesion) return null;
  return { sesion, nueva: cuenta.nueva === true };
}

export function leerMetodos(x: unknown): Metodos | null {
  const r = objeto(x);
  if (!r || typeof r.email !== 'boolean') return null;
  const google = objeto(r.google);
  const clienteWeb = google?.clienteWeb;
  if (r.google !== null && (typeof clienteWeb !== 'string' || !clienteWeb)) return null;
  return { email: r.email, google: typeof clienteWeb === 'string' ? { clienteWeb } : null };
}

// GET /cuenta
export function leerDatosCuenta(x: unknown): DatosCuenta | null {
  const r = objeto(x);
  if (!r) return null;
  const { id, email, creada, metodos, sesiones } = r;
  if (typeof id !== 'string' || (email !== null && typeof email !== 'string') || typeof creada !== 'string') return null;
  if (!Array.isArray(metodos) || !metodos.every((m) => typeof m === 'string')) return null;
  if (typeof sesiones !== 'number' || !Number.isInteger(sesiones) || sesiones < 0) return null;
  return { id, email, creada, metodos, sesiones };
}

export function crearClienteCuenta(opciones: OpcionesCliente): ClienteCuenta {
  const enviar = crearEnvio(opciones);
  const conSesion = { conSesion: true };
  return {
    async metodos(senal) {
      const metodos = leerMetodos(await enviar('GET', '/auth/metodos', null, senal));
      if (!metodos) throw malRespondido();
      return metodos;
    },
    async entrarConGoogle(idToken, nombreCelu, senal) {
      const cuerpo = { idToken, ...(nombreCelu && { nombreCelu }) };
      const entrada = leerEntrada(await enviar('POST', '/auth/google', { json: cuerpo }, senal));
      if (!entrada) throw malRespondido();
      return entrada;
    },
    async pedirCodigo(email, senal) {
      await enviar('POST', '/auth/email/codigo', { json: { email } }, senal);
    },
    async entrar(email, codigo, nombreCelu, senal) {
      const cuerpo = { email, codigo, ...(nombreCelu && { nombreCelu }) };
      const entrada = leerEntrada(await enviar('POST', '/auth/email/entrar', { json: cuerpo }, senal));
      if (!entrada) throw malRespondido();
      return entrada;
    },
    async verCuenta(senal) {
      const datos = leerDatosCuenta(await enviar('GET', '/cuenta', null, senal, conSesion));
      if (!datos) throw malRespondido();
      return datos;
    },
    async cerrarSesion(senal) {
      await enviar('DELETE', '/auth/sesion', null, senal, conSesion);
    },
    async cerrarSesionEnTodos(senal) {
      const r = objeto(await enviar('DELETE', '/auth/sesiones', null, senal, conSesion));
      return typeof r?.cerradas === 'number' ? r.cerradas : 0;
    },
    async borrarCuenta(senal) {
      await enviar('DELETE', '/cuenta', null, senal, conSesion);
    },
  };
}
