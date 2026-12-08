// Textos del aviso sobre la fuente de actividad (permiso, Android, etc.).
import type { EstadoFuente } from './consultas';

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
