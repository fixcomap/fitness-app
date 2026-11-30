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

// Textos del aviso según el estado de la fuente. null = no hace falta avisar nada.
// En Android los pasos salen de Health Connect; en iOS, del sensor de movimiento.
export function avisoPara(estado: EstadoFuente, plataforma: string): Aviso | null {
  const android = plataforma === 'android';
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
          ? 'En Android leemos los pasos de Health Connect, y en este celu no está instalado o hay que actualizarlo ' +
            'desde Play Store. Mientras tanto, cargá tus caminatas a mano y las sumamos.'
          : 'Tu celu no tiene el podómetro disponible. Cargá tus caminatas a mano y las sumamos.',
      };
    default:
      return null;
  }
}
