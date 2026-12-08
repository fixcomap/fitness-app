// La fecha de la última modificación de cada cosa que va a la copia en la nube (registros del diario, pesos,
// rutinas, el perfil, la configuración…): con ella, al juntar dos celus, gana el cambio más nuevo.
//
// No la pone cada pantalla: la pone el almacenamiento al guardar (sellarLista, sellarObjeto), comparando con
// lo que había. Lo que no cambió conserva su fecha; lo nuevo o cambiado lleva la de ahora; lo que ya trae una
// fecha distinta de la guardada (lo que vino de la nube) queda con la suya.
import { hashDe } from './copia/hash';

export interface ConModificado {
  modificado?: string; // ISO
}

const esFecha = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x));

// Para los validadores de lo guardado: { modificado } si es una fecha válida; si no, nada.
export const leerModificado = (x: unknown): ConModificado => (esFecha(x) ? { modificado: x } : {});

// La fecha en milisegundos, o null si no tiene (los guardados de antes de esta versión) o no es válida.
export function fechaModificado(x: unknown): number | null {
  const m = typeof x === 'object' && x !== null ? (x as ConModificado).modificado : undefined;
  return esFecha(m) ? Date.parse(m) : null;
}

const sinFecha = (x: object): unknown => ({ ...x, modificado: undefined });
const mismoContenido = (a: object, b: object) => hashDe(sinFecha(a)) === hashDe(sinFecha(b));

function sellar<T extends object>(anterior: T | undefined, nuevo: T, ahora: string): T {
  const fechaAnterior = (anterior as ConModificado | undefined)?.modificado;
  const fechaNueva = (nuevo as ConModificado).modificado;
  // Ya trae otra fecha: vino de la nube (o de otra parte que la puso a propósito).
  if (fechaNueva !== undefined && fechaNueva !== fechaAnterior) return nuevo;
  if (anterior && mismoContenido(anterior, nuevo)) {
    return fechaAnterior === fechaNueva ? nuevo : ({ ...nuevo, modificado: fechaAnterior } as T);
  }
  return { ...nuevo, modificado: ahora };
}

const objetoDe = (x: unknown): object | undefined => (typeof x === 'object' && x !== null && !Array.isArray(x) ? x : undefined);

// Una lista de registros con id, contra la que estaba guardada (sin validar: alcanza con el id).
export function sellarLista<T extends { id: string }>(anteriores: unknown, nuevos: readonly T[], ahora: string): T[] {
  const porId = new Map<string, object>();
  if (Array.isArray(anteriores)) {
    for (const a of anteriores) {
      const o = objetoDe(a);
      const id = (o as { id?: unknown } | undefined)?.id;
      if (o && typeof id === 'string') porId.set(id, o);
    }
  }
  return nuevos.map((n) => sellar(porId.get(n.id) as T | undefined, n, ahora));
}

// Un objeto entero (el perfil, la configuración), contra el que estaba guardado.
export const sellarObjeto = <T extends object>(anterior: unknown, nuevo: T, ahora: string): T =>
  sellar(objetoDe(anterior) as T | undefined, nuevo, ahora);
