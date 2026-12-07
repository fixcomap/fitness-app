// "Entrar con Google" en Android: le pide a Google el ID token de la cuenta que elija el usuario (con el módulo
// @react-native-google-signin/google-signin) y lo manda a la API, que lo verifica (POST /auth/google).
//
// El módulo es nativo: se carga recién al usarlo, y si el build no lo tiene (un dev build viejo) o no es Android,
// no hay botón. Solo Android por ahora: en iPhone faltan el client ID de iOS y "Entrar con Apple".
import type { Metodos } from './apiCuenta';

type Modulo = typeof import('@react-native-google-signin/google-signin');

export type ResultadoGoogle =
  | { tipo: 'token'; idToken: string }
  | { tipo: 'cancelado' }
  | { tipo: 'sin-servicios' } // el celu no tiene Google Play Services
  | { tipo: 'error' };

let cargado: Modulo | null | undefined;

// El módulo, o null si este build no lo tiene.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- se carga recién acá: el build puede no tenerlo
const cargarModulo = (): Modulo => require('@react-native-google-signin/google-signin');

export function moduloGoogle(cargar: () => Modulo = cargarModulo): Modulo | null {
  if (cargado !== undefined) return cargado;
  try {
    cargado = cargar();
  } catch {
    cargado = null;
  }
  return cargado;
}

// El botón aparece solo en Android, con Google configurado en la API y el módulo en el build.
export function mostrarGoogle(plataforma: string, metodos: Metodos | null, hayModulo: boolean): boolean {
  return plataforma === 'android' && !!metodos?.google && hayModulo;
}

// Pide el ID token. Después cierra la sesión de Google en la app (no la de la cuenta de la app): así la próxima
// vez se puede elegir otra cuenta de Google.
export async function pedirTokenGoogle(clienteWeb: string, modulo: Modulo): Promise<ResultadoGoogle> {
  const { GoogleSignin, isErrorWithCode, statusCodes } = modulo;
  try {
    GoogleSignin.configure({ webClientId: clienteWeb });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const respuesta = await GoogleSignin.signIn();
    if (respuesta.type !== 'success') return { tipo: 'cancelado' };
    const idToken = respuesta.data.idToken;
    await GoogleSignin.signOut().catch(() => {});
    return idToken ? { tipo: 'token', idToken } : { tipo: 'error' };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) return { tipo: 'cancelado' };
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { tipo: 'sin-servicios' };
    }
    return { tipo: 'error' };
  }
}

export const MENSAJES_GOOGLE = {
  sinServicios: 'Para entrar con Google hace falta Google Play Services. Entrá con tu email.',
  error: 'No pudimos entrar con Google. Probá de nuevo o entrá con tu email.',
};
