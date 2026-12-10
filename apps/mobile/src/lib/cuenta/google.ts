// "Entrar con Google" en Android: le pide a Google el ID token de la cuenta que elija el usuario (con el módulo
// @react-native-google-signin/google-signin) y lo manda a la API, que lo verifica (POST /auth/google).
//
// El módulo es nativo y opcional, como HealthKit: se carga recién al hacer falta (Android y Google configurado en
// la API) y solo si el build tiene el módulo nativo. En Expo Go o en un dev build viejo no existe: no se importa
// el paquete (su código tira "TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found") y no
// hay botón. Solo Android por ahora: en iPhone faltan el client ID de iOS y "Entrar con Apple".
import { TurboModuleRegistry } from 'react-native';

import type { Metodos } from './apiCuenta';

type Modulo = typeof import('@react-native-google-signin/google-signin');

// El nombre con que se registra el módulo nativo del paquete.
const NOMBRE_NATIVO = 'RNGoogleSignin';

export type ResultadoGoogle =
  | { tipo: 'token'; idToken: string }
  | { tipo: 'cancelado' }
  | { tipo: 'sin-servicios' } // el celu no tiene Google Play Services
  | { tipo: 'error' };

let cargado: Modulo | null | undefined;

// eslint-disable-next-line @typescript-eslint/no-require-imports -- se carga recién acá: el build puede no tenerlo
const cargarModulo = (): Modulo => require('@react-native-google-signin/google-signin');

// Si el build tiene el módulo nativo. TurboModuleRegistry.get (no getEnforcing) devuelve null sin tirar error.
const hayModuloNativo = (): boolean => TurboModuleRegistry.get(NOMBRE_NATIVO) != null;

// El módulo, o null si este build no lo tiene. Sin el nativo ni se requiere el paquete.
export function moduloGoogle(cargar: () => Modulo = cargarModulo, hayNativo: () => boolean = hayModuloNativo): Modulo | null {
  if (cargado !== undefined) return cargado;
  try {
    cargado = hayNativo() ? cargar() : null;
  } catch {
    cargado = null;
  }
  return cargado;
}

// El módulo si hay que mostrar el botón: solo en Android, con Google configurado en la API (GOOGLE_CLIENT_IDS) y
// el módulo en el build. Si no es Android o la API no tiene Google, ni se intenta cargar.
export function googleDisponible(
  plataforma: string,
  metodos: Metodos | null,
  modulo: () => Modulo | null = moduloGoogle,
): Modulo | null {
  if (plataforma !== 'android' || !metodos?.google) return null;
  return modulo();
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
