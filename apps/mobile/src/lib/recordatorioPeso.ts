// Recordatorio de pesarse: apagado por defecto; si se prende, un aviso los días y a la hora elegidos. Uno
// solo, sin repetirse ni insistir (aunque ese día no se anote el peso). Cada aviso trae un mensaje distinto,
// con onda pero sin culpa ni reto, y nada sobre subir o bajar. Funciones puras: programarlo está en
// avisoPeso.ts.

// Días de la semana: 1 lunes … 7 domingo.
export type DiaRecordatorio = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const DIAS_RECORDATORIO: readonly DiaRecordatorio[] = [1, 2, 3, 4, 5, 6, 7];
export const INICIAL_DIA: Record<DiaRecordatorio, string> = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' };
const NOMBRE_DIA: Record<DiaRecordatorio, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábados',
  7: 'domingos',
};
const CORTO_DIA: Record<DiaRecordatorio, string> = { 1: 'lun', 2: 'mar', 3: 'mié', 4: 'jue', 5: 'vie', 6: 'sáb', 7: 'dom' };

export interface RecordatorioPeso {
  activo: boolean;
  hora: number; // 0–23
  minuto: number; // 0–59
  dias: DiaRecordatorio[]; // al menos uno, ordenados
}

export const RECORDATORIO_PESO_POR_DEFECTO: RecordatorioPeso = { activo: false, hora: 8, minuto: 0, dias: [1] };

export const TITULO_RECORDATORIO_PESO = 'Peso';

// Van rotando, uno por aviso.
export const MENSAJES_RECORDATORIO_PESO: readonly string[] = [
  '⚖️ La balanza te espera, sin presión 😌',
  '☕ Antes del mate, ¿una pesada rápida?',
  '🧘 La tendencia importa, no el número de hoy. ¿Lo sumamos?',
  '🧩 Un dato más y la tendencia se arma mejor ✨',
  '🌅 Buen día. Si te pinta, anotá tu peso y seguí con lo tuyo',
  '🦶 Descalzo y antes de desayunar: el momento ideal para la balanza',
  '📝 Treinta segundos: te pesás, lo anotás y listo 🙌',
  '🤓 Dato: pesarte a la misma hora hace la tendencia más confiable',
  '🐢 Sin apuro y sin juicio: si hoy pinta, anotá tu peso',
  '🎯 Lo que cuenta es el promedio, no un día. ¿Sumamos uno?',
];

const esDia = (x: unknown): x is DiaRecordatorio => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 7;
const entre = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

// Lo guardado, o el de por defecto (apagado) si algo no cierra.
export function leerRecordatorioPeso(datos: unknown): RecordatorioPeso {
  if (!datos || typeof datos !== 'object') return RECORDATORIO_PESO_POR_DEFECTO;
  const d = datos as Record<string, unknown>;
  const dias = Array.isArray(d.dias) ? [...new Set(d.dias.filter(esDia))].sort((a, b) => a - b) : [];
  if (typeof d.activo !== 'boolean' || !entre(d.hora, 0, 23) || !entre(d.minuto, 0, 59) || dias.length === 0) {
    return RECORDATORIO_PESO_POR_DEFECTO;
  }
  return { activo: d.activo, hora: d.hora, minuto: d.minuto, dias };
}

// Prende o apaga un día; el último que queda no se puede apagar (para eso está apagar el recordatorio).
export function alternarDia(recordatorio: RecordatorioPeso, dia: DiaRecordatorio): RecordatorioPeso {
  const tiene = recordatorio.dias.includes(dia);
  if (tiene && recordatorio.dias.length === 1) return recordatorio;
  const dias = tiene ? recordatorio.dias.filter((d) => d !== dia) : [...recordatorio.dias, dia].sort((a, b) => a - b);
  return { ...recordatorio, dias };
}

// Días desde el 1/1/1970 de una fecha local.
const diaAbsoluto = (fecha: Date) => Math.floor(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / 86_400_000);

// Los próximos avisos después de `desde`, con su mensaje. A cada aviso le toca el mensaje por su número de
// orden en el calendario (semanas desde 1970 × días elegidos + cuál de los días es): dos avisos seguidos nunca
// repiten, y reprogramar no cambia qué mensaje le toca a cada uno.
// `mensajes`: los que rotan (por defecto, los de pesarse; el resumen de los lunes usa los suyos).
export function proximosAvisos(
  recordatorio: RecordatorioPeso,
  desde: Date,
  cantidad: number,
  mensajes: readonly string[] = MENSAJES_RECORDATORIO_PESO,
) {
  if (!recordatorio.activo) return [];
  const avisos: { fecha: Date; mensaje: string }[] = [];
  const dia = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  for (let i = 0; avisos.length < cantidad && i < 7 * (cantidad + 1); i++) {
    const fecha = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + i, recordatorio.hora, recordatorio.minuto);
    const diaSemana = (((fecha.getDay() + 6) % 7) + 1) as DiaRecordatorio; // 1 lunes … 7 domingo
    const posicion = recordatorio.dias.indexOf(diaSemana);
    if (posicion < 0 || fecha <= desde) continue;
    const semana = Math.floor((diaAbsoluto(fecha) + 3) / 7); // las semanas empiezan el lunes (el 1/1/1970 fue jueves)
    const orden = semana * recordatorio.dias.length + posicion;
    avisos.push({ fecha, mensaje: mensajes[orden % mensajes.length] });
  }
  return avisos;
}

export const textoHora = (hora: number, minuto: number) => `${hora}:${String(minuto).padStart(2, '0')}`;

// "Los lunes a las 8:00", "Lun, mié y vie a las 7:30", "Todos los días a las 8:00".
export function textoRecordatorio(recordatorio: RecordatorioPeso): string {
  const hora = `a las ${textoHora(recordatorio.hora, recordatorio.minuto)}`;
  const { dias } = recordatorio;
  if (dias.length === 7) return `Todos los días ${hora}`;
  if (dias.length === 1) return `Los ${NOMBRE_DIA[dias[0]]} ${hora}`;
  const cortos = dias.map((d) => CORTO_DIA[d]);
  const lista = `${cortos.slice(0, -1).join(', ')} y ${cortos[cortos.length - 1]}`;
  return `${lista[0].toUpperCase()}${lista.slice(1)} ${hora}`;
}
