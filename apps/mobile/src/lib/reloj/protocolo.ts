// Protocolo con la app del reloj (Wear OS, apps/wear). El celu es la única fuente de verdad: le manda al reloj
// el estado completo en cada cambio y el reloj le manda acciones, que el celu aplica con las mismas funciones
// que sus pantallas. Así los dos muestran siempre lo mismo. Funciones puras, con tests.
// Si cambia la forma de los mensajes, subir VERSION_PROTOCOLO y adaptar apps/wear (Protocolo.kt).
import type { Equipo } from '../../data/tipos';
import { formatearKg, INCREMENTO_KG, usaPeso } from '../entreno/progresion';
import { textoRango } from '../entreno/rangos';
import { rutinaDelDia, type Rutina } from '../entreno/rutinas';
import {
  ajustarDescanso,
  editarSerie,
  irAEjercicio,
  KG_MAXIMO,
  leerKg,
  leerReps,
  REPS_MAXIMAS,
  terminarDescanso,
  tildarSerie,
} from '../entreno/sesion';
import type { SesionEnCurso } from '../entreno/tipos';

export const VERSION_PROTOCOLO = 1;

// Lo que el reloj necesita de cada ejercicio del catálogo (el reloj no tiene el catálogo).
export interface DatosEjercicio {
  nombre: string;
  equipo: Equipo;
}

export interface SerieReloj {
  kg: string;
  reps: string;
  repsObjetivo: number;
  hecha: boolean;
}

export interface EjercicioReloj {
  nombre: string;
  conPeso: boolean;
  pasoKg: number; // cuánto suma o resta el reloj al peso (0 sin peso)
  rango: string; // "8–10"
  series: SerieReloj[];
}

export interface SesionReloj {
  id: string;
  nombre: string;
  inicio: number; // ms
  actual: number;
  ejercicios: EjercicioReloj[];
  descanso: { inicio: number; fin: number } | null; // ms
}

export interface RutinaReloj {
  id: string;
  nombre: string;
  ejercicios: number;
  deHoy: boolean;
}

export interface EstadoReloj {
  version: number;
  enviado: number; // la hora del celu (ms): el reloj corrige con ella la diferencia de hora para el descanso
  sesion: SesionReloj | null;
  rutinas: RutinaReloj[]; // la de hoy primero
  armada: number; // ejercicios de la sesión armada de hoy (0: no hay)
}

export type AccionReloj =
  | { tipo: 'tildar'; sesion: string; ejercicio: number; serie: number }
  | { tipo: 'ajustar'; sesion: string; ejercicio: number; serie: number; campo: 'kg' | 'reps'; delta: number }
  | { tipo: 'ir'; sesion: string; ejercicio: number }
  | { tipo: 'descanso'; sesion: string; deltaS: number }
  | { tipo: 'saltarDescanso'; sesion: string }
  | { tipo: 'terminar'; sesion: string }
  | { tipo: 'empezarRutina'; rutina: string }
  | { tipo: 'empezarArmada' };

// ── Del celu al reloj ──

export function estadoParaReloj({
  enCurso,
  rutinas,
  armada,
  datosDe,
  ahora,
}: {
  enCurso: SesionEnCurso | null;
  rutinas: readonly Rutina[];
  armada: number;
  datosDe: (ejercicioId: string) => DatosEjercicio | undefined;
  ahora: Date;
}): EstadoReloj {
  const conEjercicios = rutinas.filter((r) => r.ejercicios.length > 0);
  const deHoy = rutinaDelDia(conEjercicios, ahora)?.id ?? null;
  return {
    version: VERSION_PROTOCOLO,
    enviado: ahora.getTime(),
    sesion: enCurso && {
      id: enCurso.id,
      nombre: enCurso.nombre,
      inicio: Date.parse(enCurso.inicio),
      actual: enCurso.actual,
      ejercicios: enCurso.ejercicios.map((e) => {
        const datos = datosDe(e.ejercicioId);
        return {
          nombre: datos?.nombre ?? 'Ejercicio',
          conPeso: datos ? usaPeso(datos.equipo) : true,
          pasoKg: (datos ? INCREMENTO_KG[datos.equipo] : 2.5) ?? 0,
          rango: textoRango(e.rango),
          series: e.series.map(({ kg, reps, repsObjetivo, hecha }) => ({ kg, reps, repsObjetivo, hecha })),
        };
      }),
      descanso: enCurso.descanso && {
        inicio: Date.parse(enCurso.descanso.inicio),
        fin: Date.parse(enCurso.descanso.fin),
      },
    },
    rutinas: conEjercicios
      .map((r) => ({ id: r.id, nombre: r.nombre, ejercicios: r.ejercicios.length, deHoy: r.id === deHoy }))
      .sort((a, b) => Number(b.deHoy) - Number(a.deHoy)),
    armada,
  };
}

// ── Del reloj al celu ──

const esEntero = (x: unknown): x is number => Number.isInteger(x);
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100;

// Lo que manda el reloj, validado: null si no es una acción conocida (otra versión, datos rotos).
export function leerAccion(texto: string): AccionReloj | null {
  let x: Record<string, unknown>;
  try {
    const crudo: unknown = JSON.parse(texto);
    if (typeof crudo !== 'object' || crudo === null) return null;
    x = crudo as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (x.tipo) {
    case 'tildar':
      return esTexto(x.sesion) && esEntero(x.ejercicio) && esEntero(x.serie)
        ? { tipo: 'tildar', sesion: x.sesion, ejercicio: x.ejercicio, serie: x.serie }
        : null;
    case 'ajustar':
      return esTexto(x.sesion) &&
        esEntero(x.ejercicio) &&
        esEntero(x.serie) &&
        (x.campo === 'kg' || x.campo === 'reps') &&
        typeof x.delta === 'number' &&
        Number.isFinite(x.delta) &&
        Math.abs(x.delta) <= 50
        ? { tipo: 'ajustar', sesion: x.sesion, ejercicio: x.ejercicio, serie: x.serie, campo: x.campo, delta: x.delta }
        : null;
    case 'ir':
      return esTexto(x.sesion) && esEntero(x.ejercicio) ? { tipo: 'ir', sesion: x.sesion, ejercicio: x.ejercicio } : null;
    case 'descanso':
      return esTexto(x.sesion) && esEntero(x.deltaS) && Math.abs(x.deltaS) <= 600
        ? { tipo: 'descanso', sesion: x.sesion, deltaS: x.deltaS }
        : null;
    case 'saltarDescanso':
    case 'terminar':
      return esTexto(x.sesion) ? { tipo: x.tipo, sesion: x.sesion } : null;
    case 'empezarRutina':
      return esTexto(x.rutina) ? { tipo: 'empezarRutina', rutina: x.rutina } : null;
    case 'empezarArmada':
      return { tipo: 'empezarArmada' };
    default:
      return null;
  }
}

// Las acciones que cambian la sesión en curso, sin empezar ni terminar (esas las hace el estado del entreno).
export type AccionDeSesion = Extract<AccionReloj, { sesion: string }>;

export const esAccionDeSesion = (a: AccionReloj): a is AccionDeSesion => 'sesion' in a;

function ajustarValor(texto: string, campo: 'kg' | 'reps', delta: number, repsObjetivo: number): string {
  if (campo === 'kg') {
    const kg = Math.min(KG_MAXIMO, Math.max(0, (leerKg(texto) ?? 0) + delta));
    return formatearKg(kg);
  }
  const reps = Math.min(REPS_MAXIMAS, Math.max(1, (leerReps(texto) ?? repsObjetivo) + Math.round(delta)));
  return String(reps);
}

// Aplica una acción del reloj a la sesión en curso. Si es de otra sesión (vieja, o ya terminada en el celu),
// no cambia nada. `conPeso`: si el ejercicio de ese índice usa peso.
export function aplicarAccion(
  sesion: SesionEnCurso,
  accion: AccionDeSesion,
  { conPeso, ahora }: { conPeso: (indice: number) => boolean; ahora: Date },
): SesionEnCurso {
  if (accion.sesion !== sesion.id) return sesion;
  switch (accion.tipo) {
    case 'tildar':
      return tildarSerie(sesion, accion.ejercicio, accion.serie, conPeso(accion.ejercicio), ahora);
    case 'ajustar': {
      const serie = sesion.ejercicios[accion.ejercicio]?.series[accion.serie];
      if (!serie) return sesion;
      if (accion.campo === 'kg' && !conPeso(accion.ejercicio)) return sesion;
      const valor = ajustarValor(serie[accion.campo], accion.campo, accion.delta, serie.repsObjetivo);
      return editarSerie(sesion, accion.ejercicio, accion.serie, { [accion.campo]: valor });
    }
    case 'ir':
      return irAEjercicio(sesion, accion.ejercicio);
    case 'descanso':
      return ajustarDescanso(sesion, accion.deltaS, ahora);
    case 'saltarDescanso':
      return terminarDescanso(sesion);
    case 'terminar':
      return sesion; // lo resuelve el estado del entreno (guardar o descartar)
  }
}
