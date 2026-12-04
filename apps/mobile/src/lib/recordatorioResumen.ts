// Aviso de los lunes para ver "Tu semana": apagado por defecto. Uno por semana, a la hora elegida, con un
// mensaje distinto cada vez: con personalidad, sin culpa ni números. Reusa el formato del recordatorio de
// pesarse con el día fijo en lunes.
import { leerRecordatorioPeso, proximosAvisos, type RecordatorioPeso } from './recordatorioPeso';

export type RecordatorioResumen = RecordatorioPeso; // siempre con dias: [1]

export const RECORDATORIO_RESUMEN_POR_DEFECTO: RecordatorioResumen = { activo: false, hora: 9, minuto: 0, dias: [1] };
export const TITULO_RECORDATORIO_RESUMEN = 'Tu semana';

export const MENSAJES_RECORDATORIO_RESUMEN: readonly string[] = [
  '📊 Tu semana ya está lista. Pasá a mirarla cuando quieras',
  '☕ Lunes de resumen: un mate y un vistazo a tu semana',
  '🗂️ Ordené tu semana en una sola pantalla. Te espera',
  '🔎 ¿Qué tal estuvo la semana? Los datos ya están',
  '🌱 Semana nueva, resumen de la anterior. Sin apuro',
  '🧭 Un vistazo a la semana pasada para arrancar esta',
  '📬 Llegó tu resumen semanal, recién salido del horno 🥐',
  '🎬 Lo mejor de tu semana, en un minuto',
  '🤓 Kcal, pasos, entrenos: tu semana en números',
  '🗓️ Arranca la semana. ¿Miramos cómo fue la anterior?',
];

// Lo guardado, siempre los lunes.
export function leerRecordatorioResumen(datos: unknown): RecordatorioResumen {
  const leido = leerRecordatorioPeso(datos);
  const base = datos && typeof datos === 'object' ? leido : RECORDATORIO_RESUMEN_POR_DEFECTO;
  return { ...base, dias: [1] };
}

export function proximosAvisosResumen(recordatorio: RecordatorioResumen, desde: Date, cantidad: number) {
  return proximosAvisos({ ...recordatorio, dias: [1] }, desde, cantidad, MENSAJES_RECORDATORIO_RESUMEN);
}
