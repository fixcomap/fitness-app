// La respuesta de POST /cuerpo/grasa (grasa corporal con foto), validada. Aparte de grasaFoto.ts para que
// api.ts la use sin importar al revés.
export interface RangoGrasaFoto {
  desde: number; // % entero
  hasta: number;
}

const RANGO_POSIBLE = { min: 3, max: 60 };

export const rangoValido = (desde: unknown, hasta: unknown): boolean =>
  typeof desde === 'number' &&
  typeof hasta === 'number' &&
  Number.isInteger(desde) &&
  Number.isInteger(hasta) &&
  desde >= RANGO_POSIBLE.min &&
  hasta <= RANGO_POSIBLE.max &&
  desde < hasta;

// La respuesta de la API: { grasa: { desde, hasta } }. null si no es eso, o si trae un error o un estado que no
// es "ok" (por ejemplo, fotos rechazadas por desnudez): ahí nunca se muestra un número, aunque venga uno.
export function leerRespuestaGrasa(datos: unknown): RangoGrasaFoto | null {
  if (!datos || typeof datos !== 'object') return null;
  const { error, estado } = datos as { error?: unknown; estado?: unknown };
  if (error !== undefined || (estado !== undefined && estado !== 'ok')) return null;
  const grasa = (datos as { grasa?: unknown }).grasa;
  if (!grasa || typeof grasa !== 'object') return null;
  const { desde, hasta } = grasa as Record<string, unknown>;
  return rangoValido(desde, hasta) ? { desde: desde as number, hasta: hasta as number } : null;
}

