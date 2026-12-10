// Dictado con el botón de la app en "Decilo con IA": usa el reconocimiento de voz del celular (Apple o Google,
// con expo-speech-recognition), en el dispositivo cuando se puede. El audio no pasa por la app ni por nuestro
// servidor: a la pantalla le llega solo el texto, que va apareciendo en el cuadro mientras se habla.
//
// El módulo es nativo: se carga recién al usarlo. Si el build no lo tiene (Expo Go) o el permiso se niega, no hay
// botón y queda el micrófono del teclado, como antes.
import type { ExpoSpeechRecognitionErrorCode, ExpoSpeechRecognitionOptions } from 'expo-speech-recognition';

import { LARGO_DICHO } from './vozIa';

export type Reconocedor = (typeof import('expo-speech-recognition'))['ExpoSpeechRecognitionModule'];

export const IDIOMA_DICTADO = 'es-AR';

let cargado: Reconocedor | null | undefined;

// eslint-disable-next-line @typescript-eslint/no-require-imports -- se carga recién acá: el build puede no tenerlo
const cargarModulo = (): Reconocedor => require('expo-speech-recognition').ExpoSpeechRecognitionModule;

// El reconocedor, o null si este build no lo tiene.
export function moduloDictado(cargar: () => Reconocedor = cargarModulo): Reconocedor | null {
  if (cargado !== undefined) return cargado;
  try {
    cargado = cargar() ?? null;
  } catch {
    cargado = null;
  }
  return cargado;
}

// Si se muestra el botón: hay reconocedor en el celu y el permiso no se negó para siempre.
export async function puedeDictar(reconocedor: Reconocedor | null): Promise<boolean> {
  if (!reconocedor) return false;
  try {
    if (!reconocedor.isRecognitionAvailable()) return false;
    const permiso = await reconocedor.getPermissionsAsync();
    return permiso.granted || permiso.canAskAgain;
  } catch {
    return false;
  }
}

// Sin oír nada durante este tiempo, el dictado para solo.
export const SILENCIO_MS = 8000;

// El modo continuo (sigue escuchando en las pausas) anda en iPhone y en Android 13 o más nuevo.
export function soportaContinuo(plataforma: string, version: number | string): boolean {
  if (plataforma === 'ios') return true;
  return plataforma === 'android' && Number(version) >= 33;
}

export function opcionesDictado(enDispositivo: boolean, continuo = false): ExpoSpeechRecognitionOptions {
  return {
    lang: IDIOMA_DICTADO,
    interimResults: true, // el texto aparece mientras se habla
    continuous: continuo, // continuo: sigue en las pausas y para al tocar (o tras SILENCIO_MS); si no, con un silencio
    maxAlternatives: 1,
    requiresOnDeviceRecognition: enDispositivo,
    addsPunctuation: false,
    iosTaskHint: 'dictation',
  };
}

// Lo que había en el cuadro más lo dictado, separado por un espacio y sin pasar el máximo.
export function unirDictado(antes: string, dicho: string): string {
  return [antes.trimEnd(), dicho.trim()].filter(Boolean).join(' ').slice(0, LARGO_DICHO);
}

// Lo dicho en esta vez: los tramos ya cerrados más el que se está diciendo. Según el celu, cada resultado trae solo
// el tramo nuevo (se suma) o todo lo dicho desde que empezó (lo reemplaza).
export function sumarTramo(confirmado: string, tramo: string): string {
  const nuevo = tramo.trim();
  if (!confirmado) return nuevo;
  if (!nuevo) return confirmado;
  if (nuevo.toLowerCase().startsWith(confirmado.toLowerCase())) return nuevo;
  return `${confirmado} ${nuevo}`;
}

// Sin permiso o sin reconocedor: se saca el botón y queda el teclado.
const SIN_DICTADO: readonly ExpoSpeechRecognitionErrorCode[] = ['not-allowed', 'service-not-allowed', 'language-not-supported'];
// Con estos, probar en el dispositivo no tiene la culpa: no se reintenta por la red.
const NO_REINTENTAR: readonly ExpoSpeechRecognitionErrorCode[] = [
  'aborted',
  'no-speech',
  'speech-timeout',
  'audio-capture',
  'interrupted',
  'busy',
];

// Si falló el reconocimiento en el dispositivo (por ejemplo, sin el idioma descargado) y vale probar con el
// reconocimiento normal del celu.
export function reintentarSinDispositivo(error: ExpoSpeechRecognitionErrorCode): boolean {
  return !NO_REINTENTAR.includes(error);
}

export const NO_TE_ESCUCHE = 'No te escuché. Tocá el micrófono y probá de nuevo, o escribilo.';
const SIN_CONEXION = 'Para dictar hace falta conexión. Probá de nuevo o escribilo.';
const FALLO_MICROFONO = 'No pudimos usar el micrófono. Probá de nuevo o escribilo.';

// Qué decir cuando termina con un error. null: nada (lo cortó el usuario).
export function avisoDictado(error: ExpoSpeechRecognitionErrorCode): string | null {
  switch (error) {
    case 'aborted':
      return null;
    case 'no-speech':
    case 'speech-timeout':
      return NO_TE_ESCUCHE;
    case 'network':
      return SIN_CONEXION;
    default:
      return FALLO_MICROFONO;
  }
}

export type EventoDictado =
  | { tipo: 'escuchando' }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'fin'; aviso: string | null }
  | { tipo: 'sin-dictado' }; // no hay permiso o reconocedor: sacar el botón

export interface Dictado {
  iniciar: (textoActual: string) => Promise<void>;
  detener: () => void; // para y se queda con lo dicho hasta ahí
  cancelar: () => void; // corta sin esperar el final (al escribir a mano, al salir o al mandar)
  activo: () => boolean;
  destruir: () => void;
}

export interface OpcionesCrearDictado {
  continuo?: boolean; // ver soportaContinuo
  silencioMs?: number;
}

export function crearDictado(
  reconocedor: Reconocedor,
  avisar: (evento: EventoDictado) => void,
  { continuo = false, silencioMs = SILENCIO_MS }: OpcionesCrearDictado = {},
): Dictado {
  let activo = false;
  let antes = '';
  let confirmado = ''; // los tramos cerrados (isFinal) de esta vez
  let silencio: ReturnType<typeof setTimeout> | null = null;
  let enDispositivo = false;
  let huboTexto = false;
  let reintentar = false;
  let aviso: string | null = null;
  let sinDictado = false;

  const cortarSilencio = () => {
    if (silencio) clearTimeout(silencio);
    silencio = null;
  };
  // Cada vez que se oye algo, vuelve a contar; si no se oye nada en silencioMs, para (como tocar el botón).
  const contarSilencio = () => {
    cortarSilencio();
    silencio = setTimeout(() => {
      silencio = null;
      if (activo) reconocedor.stop();
    }, silencioMs);
  };

  const empezar = (dispositivo: boolean) => {
    enDispositivo = dispositivo;
    confirmado = '';
    reconocedor.start(opcionesDictado(dispositivo, continuo));
    contarSilencio();
  };

  const suscripciones = [
    reconocedor.addListener('result', (evento) => {
      if (!activo) return;
      contarSilencio();
      const tramo = evento.results[0]?.transcript ?? '';
      if (!tramo.trim()) return;
      huboTexto = true;
      const dicho = sumarTramo(confirmado, tramo);
      if (evento.isFinal) confirmado = dicho;
      avisar({ tipo: 'texto', texto: unirDictado(antes, dicho) });
    }),
    reconocedor.addListener('error', (evento) => {
      if (!activo) return;
      if (enDispositivo && !huboTexto && reintentarSinDispositivo(evento.error)) {
        reintentar = true;
        return;
      }
      if (SIN_DICTADO.includes(evento.error)) sinDictado = true;
      else aviso = avisoDictado(evento.error);
    }),
    reconocedor.addListener('end', () => {
      if (!activo) return;
      if (reintentar) {
        reintentar = false;
        try {
          empezar(false);
          return;
        } catch {
          aviso = avisoDictado('unknown');
        }
      }
      activo = false;
      cortarSilencio();
      avisar(sinDictado ? { tipo: 'sin-dictado' } : { tipo: 'fin', aviso });
    }),
  ];

  return {
    async iniciar(textoActual) {
      if (activo) return;
      let permiso;
      try {
        permiso = await reconocedor.requestPermissionsAsync();
      } catch {
        permiso = null;
      }
      if (!permiso?.granted) {
        avisar({ tipo: 'sin-dictado' });
        return;
      }
      activo = true;
      antes = textoActual;
      huboTexto = false;
      reintentar = false;
      aviso = null;
      sinDictado = false;
      avisar({ tipo: 'escuchando' });
      try {
        empezar(reconocedor.supportsOnDeviceRecognition());
      } catch {
        activo = false;
        cortarSilencio();
        avisar({ tipo: 'fin', aviso: avisoDictado('unknown') });
      }
    },
    detener() {
      if (activo) reconocedor.stop();
    },
    cancelar() {
      if (!activo) return;
      activo = false;
      cortarSilencio();
      reconocedor.abort();
      avisar({ tipo: 'fin', aviso: null });
    },
    activo: () => activo,
    destruir() {
      cortarSilencio();
      if (activo) {
        activo = false;
        reconocedor.abort();
      }
      for (const s of suscripciones) s.remove();
    },
  };
}
