// Qué se copia a la nube y cómo se parte en secciones (cada una se sube y se versiona por separado, ver
// apps/api/src/rutasCopia.js). Funciones puras: armar las secciones con los datos del celu y aplicar al celu
// las que vienen de la nube.
//
// No se copia nunca:
// - lo leído de Apple Salud o Health Connect: los pesos que vinieron de ahí y el historial de pasos y minutos
//   (vuelven solos en el celu nuevo al leer Salud otra vez);
// - el chat y los consejos del coach, las fotos (la app ni las guarda) y el caché de Open Food Facts;
// - lo que depende de cada celu: el peso con Apple Salud prendido, los permisos, el id de dispositivo, la
//   sesión de entreno en curso, y si es Premium (lo va a manejar la tienda).
import { DIAS_GUARDADOS, restarDias, type RegistroComida, leerDiarioGuardado } from '../comida/diario';
import type { Alimento } from '../comida/alimentos';
import { leerFavoritosGuardados } from '../comida/favoritos';
import { leerPropiosGuardados } from '../comida/propios';
import { leerAguaGuardada, type TomaAgua } from '../agua';
import { leerConfiguracion, type Configuracion } from '../configuracion';
import { leerSesionesGuardadas } from '../entreno/historial';
import { leerRutinasGuardadas, type Rutina } from '../entreno/rutinas';
import type { SesionGuardada } from '../entreno/tipos';
import { leerMedicionesGuardadas, type MedicionCuerpo } from '../grasaCorporal';
import { leerCargasGuardadas, type CargaPasos } from '../pasosManuales';
import { leerPerfilGuardado, type PerfilUsuario } from '../perfil';
import { leerPesosGuardados, type RegistroPeso } from '../peso';

// Lo del celu que entra en la copia (los pesos, todos: armarSecciones deja afuera los de Salud).
export interface DatosCopiables {
  perfil: PerfilUsuario | null;
  config: Configuracion;
  rutinas: Rutina[];
  entrenos: SesionGuardada[];
  pesos: RegistroPeso[];
  medidas: MedicionCuerpo[];
  agua: TomaAgua[];
  pasos: CargaPasos[];
  propios: Alimento[];
  favoritos: Alimento[];
  comidas: RegistroComida[];
}

type ConId = { id: string };
export type Secciones = Record<string, unknown>;

// perfil y config son un objeto; las demás, listas de registros con id. Las del diario y el agua van por mes
// (comidas:2026-12, agua:2026-12): así cada cambio sube solo el mes que cambió.
const OBJETOS = ['perfil', 'config'] as const;
const LISTAS = ['rutinas', 'entrenos', 'pesos', 'medidas', 'pasos', 'propios', 'favoritos'] as const;
const POR_MES = ['comidas', 'agua'] as const;
type PorMes = (typeof POR_MES)[number];

const FORMATO_MES = /^\d{4}-\d{2}$/;

export const esObjeto = (seccion: string): boolean => (OBJETOS as readonly string[]).includes(seccion);

// La parte del nombre antes del mes ('comidas:2026-12' → 'comidas'), o null si la app no conoce la sección
// (por ejemplo, una que agregue una versión más nueva de la app: se deja como está).
function tipoDe(seccion: string): { base: string; mes: string | null } | null {
  const [base, mes, ...resto] = seccion.split(':');
  if (resto.length > 0) return null;
  if (mes === undefined) return [...OBJETOS, ...LISTAS].includes(base as never) ? { base, mes: null } : null;
  return (POR_MES as readonly string[]).includes(base) && FORMATO_MES.test(mes) ? { base, mes } : null;
}

export const esConocida = (seccion: string): boolean => tipoDe(seccion) !== null;

// El celu guarda el diario y el agua de los últimos DIAS_GUARDADOS días y descarta lo más viejo. Lo que el
// celu ya descartó no es un borrado: sigue en la nube.
export const corteDe = (hoy: string): string => restarDias(hoy, DIAS_GUARDADOS);

// Los registros de esta sección que el celu ya no guarda (y que hay que conservar de la nube), o null si la
// sección no descarta nada.
export function esViejo(seccion: string, corte: string): ((registro: unknown) => boolean) | null {
  const tipo = tipoDe(seccion);
  if (!tipo?.mes) return null;
  return (r) => typeof (r as { dia?: unknown }).dia === 'string' && (r as { dia: string }).dia < corte;
}

// Un mes entero que el celu ya no guarda: no se toca (ni se baja ni se sube).
export function esMesViejo(seccion: string, corte: string): boolean {
  const tipo = tipoDe(seccion);
  return !!tipo?.mes && `${tipo.mes}-31` < corte;
}

// El valor de una sección que no hay en el celu: una lista vacía (o nada, si es un objeto).
export const vacioDe = (seccion: string): unknown => (esObjeto(seccion) ? null : []);

// Lo que se guarda en el celu de una sección: sin lo que el celu ya descartó por viejo.
export function vistaLocal(seccion: string, valor: unknown, corte: string): unknown {
  const viejo = esViejo(seccion, corte);
  return viejo && Array.isArray(valor) ? valor.filter((r) => !viejo(r)) : valor;
}

function sin<T extends object, K extends keyof T>(objeto: T, clave: K): Omit<T, K> {
  const copia = { ...objeto };
  delete copia[clave];
  return copia;
}

// La configuración que es de cada celu: no sube a la copia y, al aplicar lo de la nube, queda la del celu.
export const CONFIG_DE_CADA_CELU = ['pesoAppleSalud', 'avisoSinPasosCerrado'] as const satisfies readonly (keyof Configuracion)[];

function configParaCopiar(config: Configuracion): Partial<Configuracion> {
  const copia: Partial<Configuracion> = { ...config };
  for (const clave of CONFIG_DE_CADA_CELU) delete copia[clave];
  return copia;
}

const configDelCelu = (config: Configuracion) =>
  Object.fromEntries(CONFIG_DE_CADA_CELU.map((clave) => [clave, config[clave]]));

function porMes<T extends { dia: string }>(base: PorMes, registros: readonly T[], secciones: Secciones) {
  for (const r of registros) {
    const nombre = `${base}:${r.dia.slice(0, 7)}`;
    ((secciones[nombre] ??= []) as T[]).push(r);
  }
}

// Las secciones con los datos del celu. Las listas vacías no van: una sección que no está vale lo mismo que
// una vacía (vacioDe).
export function armarSecciones(datos: DatosCopiables): Secciones {
  const secciones: Secciones = {};
  if (datos.perfil) secciones.perfil = sin(datos.perfil, 'esPremium');
  secciones.config = configParaCopiar(datos.config);
  const listas: Record<(typeof LISTAS)[number], readonly ConId[]> = {
    rutinas: datos.rutinas,
    entrenos: datos.entrenos,
    pesos: datos.pesos.filter((p) => p.origen === 'app'),
    medidas: datos.medidas,
    pasos: datos.pasos,
    propios: datos.propios,
    favoritos: datos.favoritos,
  };
  for (const [nombre, lista] of Object.entries(listas)) if (lista.length > 0) secciones[nombre] = [...lista];
  porMes('comidas', datos.comidas, secciones);
  porMes('agua', datos.agua, secciones);
  return secciones;
}

const comoLista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

// Lo del celu con las secciones que vinieron de la nube (ya juntadas) en lugar de las suyas. Pasa todo por
// las mismas validaciones que lo que se lee del almacenamiento: un dato roto de la nube no entra. Lo que no se
// copia (los pesos de Salud, Premium y la configuración de cada celu) queda como estaba en el celu.
export function aplicarSecciones(local: DatosCopiables, secciones: Secciones): DatosCopiables {
  const datos: DatosCopiables = { ...local };
  const tiene = (nombre: string) => Object.prototype.hasOwnProperty.call(secciones, nombre);

  if (tiene('perfil') && secciones.perfil) {
    const perfil = leerPerfilGuardado({ ...(secciones.perfil as object), esPremium: local.perfil?.esPremium ?? false });
    if (perfil) datos.perfil = perfil;
  }
  if (tiene('config') && secciones.config) {
    datos.config = leerConfiguracion({ ...(secciones.config as object), ...configDelCelu(local.config) });
  }
  if (tiene('rutinas')) datos.rutinas = leerRutinasGuardadas(comoLista(secciones.rutinas));
  if (tiene('entrenos')) datos.entrenos = leerSesionesGuardadas(comoLista(secciones.entrenos));
  if (tiene('medidas')) datos.medidas = leerMedicionesGuardadas(comoLista(secciones.medidas));
  if (tiene('pasos')) datos.pasos = leerCargasGuardadas(comoLista(secciones.pasos));
  if (tiene('propios')) datos.propios = leerPropiosGuardados(comoLista(secciones.propios));
  if (tiene('favoritos')) datos.favoritos = leerFavoritosGuardados(comoLista(secciones.favoritos));
  if (tiene('pesos')) {
    // Los de la app vienen de la nube; los de Salud quedan los del celu. Si un día tiene los dos, el anotado.
    const deLaApp = comoLista(secciones.pesos).filter((p) => (p as RegistroPeso | null)?.origen === 'app');
    const dias = new Set(deLaApp.map((p) => (p as RegistroPeso).dia));
    const deSalud = local.pesos.filter((p) => p.origen !== 'app' && !dias.has(p.dia));
    datos.pesos = leerPesosGuardados([...deSalud, ...deLaApp]);
  }
  for (const base of POR_MES) {
    const meses = Object.keys(secciones).filter((s) => tipoDe(s)?.base === base);
    if (meses.length === 0) continue;
    const reemplazados = new Set(meses.map((s) => s.slice(base.length + 1)));
    const actuales = base === 'comidas' ? local.comidas : local.agua;
    const quedan = actuales.filter((r) => !reemplazados.has(r.dia.slice(0, 7)));
    const nuevos = meses.flatMap((s) => comoLista(secciones[s]));
    if (base === 'comidas') datos.comidas = leerDiarioGuardado([...quedan, ...nuevos]);
    else datos.agua = leerAguaGuardada([...quedan, ...nuevos]);
  }
  return datos;
}
