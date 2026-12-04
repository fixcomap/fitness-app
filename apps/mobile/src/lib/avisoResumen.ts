// Programa el aviso de los lunes de "Tu semana" (ver recordatorioResumen.ts y avisos.ts).
import { cancelarAvisos, programarAvisos } from './avisos';
import { proximosAvisosResumen, TITULO_RECORDATORIO_RESUMEN, type RecordatorioResumen } from './recordatorioResumen';

const PREFIJO = 'recordatorio-resumen-';
export const AVISOS_RESUMEN_PROGRAMADOS = 16; // 16 lunes: unos 4 meses

export const cancelarRecordatorioResumen = () => cancelarAvisos(PREFIJO);

export function programarRecordatorioResumen(
  recordatorio: RecordatorioResumen,
  { pedirPermiso = true, ahora = new Date() }: { pedirPermiso?: boolean; ahora?: Date } = {},
): Promise<boolean> {
  return programarAvisos({
    prefijo: PREFIJO,
    titulo: TITULO_RECORDATORIO_RESUMEN,
    avisos: proximosAvisosResumen(recordatorio, ahora, AVISOS_RESUMEN_PROGRAMADOS),
    pedirPermiso,
  });
}
