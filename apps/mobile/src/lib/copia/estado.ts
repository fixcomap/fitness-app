// Lo que el celu recuerda de la copia de una cuenta: qué decidió el usuario al entrar y, de cada sección, la
// versión de la nube, la huella de lo que quedó en el celu y la base para juntar (ver juntar.ts).
import type { Base } from './juntar';

export interface EstadoSeccion {
  version: number;
  hash: string; // de la sección en el celu después de sincronizar
  base: Base; // lo que quedó en la nube
}

export interface EstadoCopia {
  cuenta: string;
  // pendiente: la nube ya tenía datos y todavía no se eligió qué hacer ("¿Traer tus datos?"): no se sincroniza.
  decision: 'pendiente' | 'lista';
  secciones: Record<string, EstadoSeccion>;
  ultima: string | null; // ISO: la última copia completa
}

const objeto = (x: unknown): Record<string, unknown> | null =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

function leerBase(x: unknown): Base | null {
  if (typeof x === 'string') return x;
  const o = objeto(x);
  if (!o || !Object.values(o).every((v) => typeof v === 'string')) return null;
  return o as Record<string, string>;
}

// El estado guardado, si es de esta cuenta. Uno roto o de otra cuenta es como no tener (se empieza de cero).
export function leerEstadoCopia(x: unknown, cuenta: string): EstadoCopia | null {
  const o = objeto(x);
  if (!o || o.cuenta !== cuenta || (o.decision !== 'pendiente' && o.decision !== 'lista')) return null;
  const secciones: Record<string, EstadoSeccion> = {};
  for (const [nombre, valor] of Object.entries(objeto(o.secciones) ?? {})) {
    const s = objeto(valor);
    const base = leerBase(s?.base);
    if (!s || !Number.isInteger(s.version) || (s.version as number) < 0 || typeof s.hash !== 'string' || base === null) continue;
    secciones[nombre] = { version: s.version as number, hash: s.hash, base };
  }
  return { cuenta, decision: o.decision, secciones, ultima: typeof o.ultima === 'string' ? o.ultima : null };
}

export const estadoNuevo = (cuenta: string, decision: EstadoCopia['decision']): EstadoCopia => ({
  cuenta,
  decision,
  secciones: {},
  ultima: null,
});
