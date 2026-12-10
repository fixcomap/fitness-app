// Programa el recordatorio de pesarse (ver recordatorioPeso.ts y avisos.ts). El permiso se pide recién cuando
// el usuario prende el recordatorio.
import { cancelarAvisos, programarAvisos } from './avisos';
import { proximosAvisos, TITULO_RECORDATORIO_PESO, type RecordatorioPeso } from './recordatorioPeso';

const PREFIJO = 'recordatorio-peso-';
// Cuántos avisos quedan programados: con un día por semana alcanzan para más de 9 meses; con todos los días,
// para 40 días. iOS acepta hasta 64 notificaciones programadas por app (el resumen de los lunes usa otras 16).
export const AVISOS_PROGRAMADOS = 40;

export const cancelarRecordatorioPeso = () => cancelarAvisos(PREFIJO);

// Reprograma los avisos según el recordatorio (apagado: los cancela). Devuelve false si está prendido pero no
// se pudo programar (sin permiso para notificaciones o un error). Al abrir la app se reprograma sin pedir
// permiso (pedirPermiso: false).
export function programarRecordatorioPeso(
  recordatorio: RecordatorioPeso,
  { pedirPermiso = true, ahora = new Date() }: { pedirPermiso?: boolean; ahora?: Date } = {},
): Promise<boolean> {
  return programarAvisos({
    prefijo: PREFIJO,
    titulo: TITULO_RECORDATORIO_PESO,
    avisos: proximosAvisos(recordatorio, ahora, AVISOS_PROGRAMADOS),
    pedirPermiso,
  });
}
