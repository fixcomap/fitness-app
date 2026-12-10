// "Reportar respuesta" de la IA: lo que se manda a la API (POST /reportes), que nos llega por mail. Solo texto:
// la respuesta de la IA tal como vino (en el coach, también el mensaje que la generó), el motivo y el comentario.
// Nunca fotos. Funciones puras.
import type { AccionCoach } from './coach/acciones';
import type { MensajeGuardado } from './coach/chat';
import type { ItemFoto } from './comida/respuestaFoto';
import type { TablaFoto } from './comida/respuestaTabla';

export type OrigenReporte = 'coach' | 'foto' | 'texto' | 'tabla';
export type MotivoReporte = 'ofensiva' | 'peligrosa' | 'incorrecta' | 'otra';

export const MOTIVOS_REPORTE: readonly { motivo: MotivoReporte; texto: string }[] = [
  { motivo: 'ofensiva', texto: 'Es ofensiva o inapropiada' },
  { motivo: 'peligrosa', texto: 'Puede ser peligrosa para la salud' },
  { motivo: 'incorrecta', texto: 'Está mal o no tiene sentido' },
  { motivo: 'otra', texto: 'Otra cosa' },
];

// Los mismos topes que la API (src/reportes.js).
export const LARGOS_REPORTE = { respuesta: 6000, pregunta: 2000, comentario: 500 } as const;

// Lo que se reporta: la respuesta y, en el coach, el mensaje de la persona que la generó.
export interface ContenidoReporte {
  respuesta: string;
  pregunta?: string;
}

export interface PedidoReporte extends ContenidoReporte {
  origen: OrigenReporte;
  motivo: MotivoReporte;
  comentario?: string;
  version?: string;
  plataforma?: 'android' | 'ios';
}

export const TEXTO_GRACIAS = 'Gracias. Vamos a revisar esta respuesta.';

function recortar(texto: string, maximo: number): string {
  const limpio = texto.trim();
  return limpio.length <= maximo ? limpio : `${limpio.slice(0, maximo - 1)}…`;
}

const numero = (n: number) => String(Math.round(n * 10) / 10);
const macros = (x: { kcal: number; proteinas: number; carbos: number; grasas: number }) =>
  `${numero(x.kcal)} kcal (P ${numero(x.proteinas)} g · C ${numero(x.carbos)} g · G ${numero(x.grasas)} g)`;

// Las propuestas de una respuesta del coach, sin el id (que no dice nada).
function textoAcciones(acciones: readonly AccionCoach[]): string {
  return acciones.map(({ id: _id, ...resto }) => `- ${JSON.stringify(resto)}`).join('\n');
}

// Un mensaje del coach y el último de la persona antes de él. null si no está o no es del coach.
export function contenidoCoach(mensajes: readonly MensajeGuardado[], id: string): ContenidoReporte | null {
  const i = mensajes.findIndex((m) => m.id === id);
  const mensaje = mensajes[i];
  if (!mensaje || mensaje.rol !== 'coach') return null;
  const acciones = mensaje.acciones.map((a) => a.accion);
  const respuesta = acciones.length > 0 ? `${mensaje.texto}\n\nPropuestas:\n${textoAcciones(acciones)}` : mensaje.texto;
  const pregunta = mensajes
    .slice(0, i)
    .reverse()
    .find((m) => m.rol === 'usuario')?.texto;
  return { respuesta, ...(pregunta ? { pregunta } : {}) };
}

// Lo que encontró la IA en la foto del plato o en lo dicho, tal como vino (antes de que la persona lo cambie).
export function contenidoItems(items: readonly ItemFoto[]): ContenidoReporte {
  const lineas = items.flatMap((item) => [
    `${item.nombre}: ${numero(item.gramos)} g, ${macros(item)}, confianza ${Math.round(item.confianza * 100)} %`,
    ...(item.ingredientes ?? []).map(
      (ing) => `  - ${ing.nombre} (${ing.estado}): ${numero(ing.gramos)} g, ${macros(ing)}`,
    ),
  ]);
  return { respuesta: lineas.length > 0 ? lineas.join('\n') : '(no encontró comida)' };
}

// Lo que leyó la IA de la tabla nutricional.
export function contenidoTabla(tabla: TablaFoto): ContenidoReporte {
  const nombre = [tabla.nombre, tabla.marca].filter(Boolean).join(' · ') || '(sin nombre)';
  const porcion = tabla.porcion ? `, porción de ${numero(tabla.porcion)} ${tabla.unidad}` : '';
  const base = tabla.base === 'porcion' ? ' (la etiqueta venía por porción)' : '';
  return { respuesta: `${nombre}: cada 100 ${tabla.unidad}, ${macros(tabla)}${porcion}${base}` };
}

// El pedido a la API, con los textos recortados a lo que acepta.
export function pedidoReporte(
  origen: OrigenReporte,
  motivo: MotivoReporte,
  contenido: ContenidoReporte,
  comentario: string,
  app: { version?: string; plataforma?: string },
): PedidoReporte {
  const comentarioLimpio = recortar(comentario, LARGOS_REPORTE.comentario);
  const plataforma = app.plataforma === 'android' || app.plataforma === 'ios' ? app.plataforma : undefined;
  return {
    origen,
    motivo,
    respuesta: recortar(contenido.respuesta, LARGOS_REPORTE.respuesta),
    ...(contenido.pregunta?.trim() ? { pregunta: recortar(contenido.pregunta, LARGOS_REPORTE.pregunta) } : {}),
    ...(comentarioLimpio ? { comentario: comentarioLimpio } : {}),
    ...(app.version && /^[0-9A-Za-z.+-]{1,20}$/.test(app.version) ? { version: app.version } : {}),
    ...(plataforma ? { plataforma } : {}),
  };
}
