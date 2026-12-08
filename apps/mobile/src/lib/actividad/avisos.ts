// Textos del aviso sobre la fuente de actividad (permiso, Android, etc.).
import { mismoDia, sumarDias, inicioDelDia } from '../fechas';
import type { EstadoFuente, PasosDelDia } from './consultas';

// Nombre de un ícono de Ionicons.
export type IconoAviso = 'walk-outline' | 'lock-closed-outline' | 'information-circle-outline';

export interface Aviso {
  icono: IconoAviso;
  titulo: string;
  texto: string;
  boton?: { texto: string; accion: 'permitir' | 'ajustes' };
}

const TEXTO_COACH = 'Si usás el coach, le mandamos tu total de pasos de cada día para personalizar sus respuestas.';

// Nombre de la fuente de iOS cuando lee de Apple Salud (ver fuenteAppleSalud.ts).
export const NOMBRE_APPLE_SALUD = 'Apple Salud';

// Textos del aviso según el estado de la fuente. null = no hace falta avisar nada.
// En Android los pasos salen de Health Connect; en iOS, de Apple Salud o, si no está, del sensor de movimiento.
export function avisoPara(estado: EstadoFuente, plataforma: string, fuente = ''): Aviso | null {
  const android = plataforma === 'android';
  if (!android && fuente === NOMBRE_APPLE_SALUD) return avisoAppleSalud(estado);
  switch (estado) {
    case 'sin-preguntar':
      return {
        icono: 'walk-outline',
        titulo: 'Contá tus pasos solo',
        texto: android
          ? 'Leemos tus pasos de Health Connect, donde los guardan el celu, el reloj u otras apps, ' +
            `para contar tus pasos y tus minutos activos. Solo pedimos los pasos. ${TEXTO_COACH}`
          : `Usamos el sensor de movimiento del celu para contar tus pasos y tus minutos activos. ${TEXTO_COACH}`,
        boton: { texto: 'Permitir', accion: 'permitir' },
      };
    case 'denegado':
      return android
        ? {
            icono: 'lock-closed-outline',
            titulo: 'El permiso de Health Connect está apagado',
            texto:
              'Para contar tus pasos, abrí Health Connect, entrá a los permisos de esta app y activá Pasos. ' +
              'Mientras tanto, cargá tus caminatas a mano.',
            boton: { texto: 'Abrir Health Connect', accion: 'ajustes' },
          }
        : {
            icono: 'lock-closed-outline',
            titulo: 'El permiso de movimiento está apagado',
            texto:
              'Para contar tus pasos, andá a Ajustes › Privacidad y seguridad › Movimiento y forma física ' +
              'y activalo para esta app. Mientras tanto, cargá tus caminatas a mano.',
            boton: { texto: 'Abrir Ajustes', accion: 'ajustes' },
          };
    case 'no-disponible':
      return {
        icono: 'information-circle-outline',
        titulo: 'Este celu no nos pasa los pasos',
        texto: android
          ? 'En Android leemos los pasos de Health Connect. Para que lleguen hacen falta dos cosas: Health Connect ' +
            'instalado y al día (desde Play Store) y una app que cuente tus pasos y los guarde ahí, por ejemplo ' +
            'Google Fit. Mientras tanto, cargá tus caminatas a mano y las sumamos.'
          : 'Tu celu no tiene el podómetro disponible. Cargá tus caminatas a mano y las sumamos.',
      };
    default:
      return null;
  }
}

// iOS con Apple Salud. iOS no le dice a la app si le negaron la lectura (le devuelve 0 pasos), así que
// "denegado" solo llega si no se pudo preguntar; el texto de "sin preguntar" ya dice dónde se cambia.
function avisoAppleSalud(estado: EstadoFuente): Aviso | null {
  switch (estado) {
    case 'sin-preguntar':
      return {
        icono: 'walk-outline',
        titulo: 'Contá tus pasos solo',
        texto:
          'Leemos tus pasos de Apple Salud, donde los guardan el iPhone, el reloj u otras apps, para contar tus ' +
          `pasos y tus minutos activos. Solo pedimos los pasos. ${TEXTO_COACH}`,
        boton: { texto: 'Permitir', accion: 'permitir' },
      };
    case 'denegado':
      return {
        icono: 'lock-closed-outline',
        titulo: 'El permiso de Apple Salud está apagado',
        texto:
          'Para contar tus pasos, abrí Salud, tocá tu foto › Apps, elegí esta app y activá Pasos. ' +
          'Mientras tanto, cargá tus caminatas a mano.',
        boton: { texto: 'Abrir Salud', accion: 'ajustes' },
      };
    case 'no-disponible':
      return {
        icono: 'information-circle-outline',
        titulo: 'Este celu no nos pasa los pasos',
        texto: 'Apple Salud no está disponible en este celu. Cargá tus caminatas a mano y las sumamos.',
      };
    default:
      return null;
  }
}

// ── Health Connect activo pero sin pasos ──
// Con Health Connect instalado y el permiso dado, la app puede seguir sin pasos: Health Connect no cuenta
// pasos solo, hace falta una app que los cuente y los guarde ahí. Si pasaron 3 días seguidos sin ningún paso
// (los 3 anteriores a hoy, y hoy tampoco), se avisa una vez, sin insistir: se puede cerrar y no vuelve.

export const DIAS_SIN_PASOS = 3;

export const AVISO_SIN_PASOS: Aviso = {
  icono: 'information-circle-outline',
  titulo: 'No recibimos pasos',
  texto: '¿Tenés una app que los cuente y los guarde en Health Connect, como Google Fit?',
};

// true si la fuente no dio ni un paso hoy ni en los DIAS_SIN_PASOS días anteriores. pasos: los del sensor por
// día (sin las cargas manuales), del más viejo a hoy; si faltan días (todavía no se leyeron), false.
export function sinPasosRecientes(pasos: readonly PasosDelDia[], pasosHoy: number, ahora: Date): boolean {
  if (pasosHoy > 0) return false;
  const hoy = inicioDelDia(ahora);
  for (let i = 1; i <= DIAS_SIN_PASOS; i++) {
    const dia = pasos.find((p) => mismoDia(p.dia, sumarDias(hoy, -i)));
    if (!dia || dia.pasos > 0) return false;
  }
  return true;
}

// El aviso, solo en Android con Health Connect activo, si no hubo pasos y no se cerró antes.
export function avisoSinPasos(plataforma: string, estado: EstadoFuente, sinPasos: boolean, cerrado: boolean): Aviso | null {
  return plataforma === 'android' && estado === 'activa' && sinPasos && !cerrado ? AVISO_SIN_PASOS : null;
}
