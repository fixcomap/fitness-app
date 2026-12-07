// Juntar una sección del celu con la de la nube cuando las dos cambiaron (por ejemplo, dos celus con la misma
// cuenta). Funciones puras. Se junta a tres bandas: contra la "base", lo que había en la nube la última vez que
// este celu sincronizó (de cada registro solo su huella). Así se sabe qué cambió de cada lado:
// - un registro que cambió solo de un lado queda con ese cambio;
// - si cambió de los dos lados (o no hay base, la primera vez que se junta), gana el más nuevo según su fecha
//   de modificación (modificado.ts); si alguno no tiene fecha, gana el del celu;
// - uno que se borró de un lado y no cambió del otro queda borrado;
// - sin base, se suman los dos lados.
// El perfil y la configuración son un objeto entero: el que cambió desde la base; si cambiaron los dos, el más
// nuevo, y sin fechas, el del celu; sin base, el más nuevo, y sin fechas, el de la nube.
// Lo que el celu descarta por viejo (diario y agua de más de 120 días) tampoco queda en la nube: la nube no
// guarda más que el celu.
import { hashDe, hashLista } from './hash';
import { fechaModificado } from '../modificado';
import { esObjeto, vacioDe, vistaLocal } from './secciones';

type Registro = { id: string } & Record<string, unknown>;

// Lo que se recuerda de la nube después de sincronizar: la huella del objeto, o la de cada registro por id.
export type Base = string | Record<string, string>;

export type ModoJuntar = 'juntar' | 'reemplazar';

const esRegistro = (x: unknown): x is Registro =>
  typeof x === 'object' && x !== null && typeof (x as { id?: unknown }).id === 'string';
const registros = (x: unknown): Registro[] => (Array.isArray(x) ? x.filter(esRegistro) : []);

export function hashSeccion(seccion: string, valor: unknown): string {
  return esObjeto(seccion) ? hashDe(valor) : hashLista(registros(valor));
}

export function baseDe(seccion: string, valor: unknown): Base {
  if (esObjeto(seccion)) return hashDe(valor);
  return Object.fromEntries(registros(valor).map((r) => [r.id, hashDe(r)]));
}

// Pesos y medidas: uno por día. Si al juntar quedan dos del mismo día, el medido más tarde.
const UNO_POR_DIA = new Set(['pesos', 'medidas']);

function unoPorDia(lista: Registro[]): Registro[] {
  const porDia = new Map<string, Registro>();
  const sinDia: Registro[] = [];
  for (const r of lista) {
    if (typeof r.dia !== 'string') {
      sinDia.push(r);
      continue;
    }
    const otro = porDia.get(r.dia);
    if (!otro || String(r.medido ?? '') > String(otro.medido ?? '')) porDia.set(r.dia, r);
  }
  return [...porDia.values(), ...sinDia];
}

// El que queda de dos versiones del mismo registro (o del mismo objeto). sinFechas: cuál gana si cambiaron los
// dos lados y alguno no tiene fecha.
function elegir<T>(local: T, remoto: T, base: string | undefined, sinFechas: 'local' | 'remoto'): T {
  const hashLocal = hashDe(local);
  const hashRemoto = hashDe(remoto);
  if (hashLocal === hashRemoto) return local;
  if (base !== undefined) {
    if (hashLocal === base) return remoto; // solo cambió en la nube
    if (hashRemoto === base) return local; // solo cambió en el celu
  }
  const fechaLocal = fechaModificado(local);
  const fechaRemoto = fechaModificado(remoto);
  if (fechaLocal !== null && fechaRemoto !== null) return fechaRemoto > fechaLocal ? remoto : local;
  return sinFechas === 'local' ? local : remoto;
}

function juntarLista(base: Record<string, string> | null, local: Registro[], remoto: Registro[]): Registro[] {
  const enLocal = new Map(local.map((r) => [r.id, r]));
  const enRemoto = new Map(remoto.map((r) => [r.id, r]));
  const resultado: Registro[] = [];
  for (const id of new Set([...enLocal.keys(), ...enRemoto.keys()])) {
    const l = enLocal.get(id);
    const r = enRemoto.get(id);
    const b = base?.[id];
    if (l && r) {
      resultado.push(elegir(l, r, b, 'local'));
    } else if (l) {
      // Solo en el celu: nuevo, o borrado en la nube. Si se borró allá y acá no cambió, queda borrado.
      if (!(b !== undefined && hashDe(l) === b)) resultado.push(l);
    } else if (r) {
      // Solo en la nube: nuevo, o borrado en el celu. Si se borró acá y allá no cambió, queda borrado.
      if (!(b !== undefined && hashDe(r) === b)) resultado.push(r);
    }
  }
  return resultado;
}

// La sección juntada, sin lo más viejo que el corte. base: la de la última sincronización, o null si no hay.
// corte: el día desde el que el celu guarda el diario y el agua. reemplazar: vale solo lo de la nube.
export function juntarSeccion(
  seccion: string,
  { base, local, remoto, corte, modo = 'juntar' }: { base: Base | null; local: unknown; remoto: unknown; corte: string; modo?: ModoJuntar },
): unknown {
  if (esObjeto(seccion)) {
    if (remoto === null || remoto === undefined) return local;
    if (local === null || local === undefined || modo === 'reemplazar') return remoto;
    return typeof base === 'string' ? elegir(local, remoto, base, 'local') : elegir(local, remoto, undefined, 'remoto');
  }
  if (modo === 'reemplazar') return vistaLocal(seccion, Array.isArray(remoto) ? remoto : vacioDe(seccion), corte);
  const lista = juntarLista(base !== null && typeof base === 'object' ? base : null, registros(local), registros(remoto));
  return vistaLocal(seccion, UNO_POR_DIA.has(seccion) ? unoPorDia(lista) : lista, corte);
}
