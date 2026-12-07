// El peso con Apple Salud (opcional, desde Perfil): qué se trae de Salud y qué se le manda. Funciones puras;
// lo nativo está en healthkit.ts y la orquestación en sincronizarPeso.ts.
//
// - Leer: los pesos de Salud que no anotó esta app entran con origen 'apple-health' y su id en Salud
//   (idExterno), uno por día (el último medido). Sin duplicados: un peso que ya está no vuelve a entrar. Si
//   ese día hay un peso del usuario, gana el suyo.
// - Escribir: cada peso anotado o editado en la app va a Salud y guarda el id que le dio Salud (idExterno). Si
//   se edita, se borra el de antes en Salud y se escribe el nuevo; si se borra, se borra también en Salud.
//   Sólo se tocan en Salud los pesos que escribió esta app: los de otras apps no se pueden ni se deben borrar.
// - Un peso importado que el usuario edita pasa a ser suyo (origen 'app'). Uno importado que se borra, o que
//   reemplaza un peso del usuario, queda descartado: no se vuelve a traer.
import { LIMITES } from '../perfil';
import { redondearKg, type RegistroPeso } from '../peso';

// Lo que dice el interruptor de Perfil. Tiene que avisar que los pesos de Salud llegan al coach, que usa IA.
export const TITULO_PESO_APPLE_SALUD = 'Peso en Apple Salud';
export const AYUDA_PESO_APPLE_SALUD =
  'Trae los pesos que tengas en Salud y guarda allá los que anotes acá. Los pesos de Salud se usan en el chat ' +
  'del coach, que se procesa con IA. Si lo apagás, lo que ya se trajo queda en la app y no se borra nada en Salud.';
export const AVISO_SALUD_NO_DISPONIBLE = 'Apple Salud no está disponible en este celular.';

// Una muestra de peso de Salud (HKQuantityTypeIdentifierBodyMass), en kg.
export interface MuestraPeso {
  uuid: string;
  kg: number;
  medido: string; // ISO
  deLaApp: boolean; // la escribió esta app (su origen en Salud es la app)
}

// Hasta cuántos ids descartados se recuerdan (los más nuevos).
export const MAXIMO_DESCARTADOS = 1000;

const kgValido = (kg: number) => Number.isFinite(kg) && kg >= LIMITES.pesoKg.min && kg <= LIMITES.pesoKg.max;

// Los pesos de la app con los de Salud. diaDe: el día ('AAAA-MM-DD', en hora local) de un momento ISO.
// Devuelve los mismos registros (el mismo arreglo) si no cambia nada.
export function combinarPesosDeSalud(
  registros: readonly RegistroPeso[],
  muestras: readonly MuestraPeso[],
  descartados: readonly string[],
  diaDe: (iso: string) => string,
  nuevoId: () => string,
): readonly RegistroPeso[] {
  const fuera = new Set(descartados);
  // Por día, la última medida (las de esta app, las descartadas y las imposibles no cuentan).
  const porDia = new Map<string, MuestraPeso>();
  for (const m of muestras) {
    if (m.deLaApp || fuera.has(m.uuid) || !kgValido(m.kg) || Number.isNaN(Date.parse(m.medido))) continue;
    const dia = diaDe(m.medido);
    const anterior = porDia.get(dia);
    if (!anterior || Date.parse(m.medido) > Date.parse(anterior.medido)) porDia.set(dia, m);
  }
  let resultado = [...registros];
  let cambio = false;
  for (const [dia, m] of porDia) {
    const existente = resultado.find((r) => r.dia === dia);
    const kg = redondearKg(m.kg);
    // El peso del usuario (o de otra fuente) gana.
    if (existente && existente.origen !== 'apple-health') continue;
    if (existente && existente.idExterno === m.uuid && existente.kg === kg && existente.medido === m.medido) continue;
    const registro: RegistroPeso = {
      id: existente?.id ?? nuevoId(),
      dia,
      medido: m.medido,
      kg,
      origen: 'apple-health',
      idExterno: m.uuid,
    };
    resultado = [...resultado.filter((r) => r.dia !== dia), registro];
    cambio = true;
  }
  return cambio ? resultado.sort((a, b) => a.dia.localeCompare(b.dia)) : registros;
}

export interface CambiosSalud {
  escribir: RegistroPeso[]; // pesos del usuario nuevos o cambiados: van a Salud
  borrar: string[]; // ids en Salud de pesos que escribió esta app y ya no están (o cambiaron)
  descartar: string[]; // ids en Salud de pesos importados que se borraron o reemplazaron: no se vuelven a traer
}

// Qué hay que hacer en Salud entre una versión de los pesos y la siguiente.
export function cambiosParaSalud(antes: readonly RegistroPeso[], despues: readonly RegistroPeso[]): CambiosSalud {
  const previos = new Map(antes.map((r) => [r.id, r]));
  const siguen = new Set(despues.map((r) => r.id));
  const cambios: CambiosSalud = { escribir: [], borrar: [], descartar: [] };
  const sacar = (a: RegistroPeso) => {
    if (!a.idExterno) return;
    if (a.origen === 'app') cambios.borrar.push(a.idExterno);
    else if (a.origen === 'apple-health') cambios.descartar.push(a.idExterno);
  };
  for (const r of despues) {
    const a = previos.get(r.id);
    const cambiado = !a || a.kg !== r.kg || a.medido !== r.medido || a.origen !== r.origen || a.dia !== r.dia;
    if (r.origen === 'app' && cambiado) {
      cambios.escribir.push(r);
      if (a) sacar(a);
    } else if (a && a.origen === 'apple-health' && a.idExterno && a.idExterno !== r.idExterno) {
      cambios.descartar.push(a.idExterno);
    }
  }
  for (const a of antes) if (!siguen.has(a.id)) sacar(a);
  return cambios;
}

// Guarda el id que le dio Salud a un peso recién escrito (si sigue estando igual).
export function conIdExterno(
  registros: readonly RegistroPeso[],
  escrito: RegistroPeso,
  uuid: string,
): readonly RegistroPeso[] {
  const actual = registros.find((r) => r.id === escrito.id);
  if (!actual || actual.origen !== 'app' || actual.kg !== escrito.kg || actual.medido !== escrito.medido) {
    return registros;
  }
  return registros.map((r) => (r.id === escrito.id ? { ...r, idExterno: uuid } : r));
}

// Suma ids descartados (sin repetir), quedándose con los últimos MAXIMO_DESCARTADOS.
export function sumarDescartados(descartados: readonly string[], nuevos: readonly string[]): string[] {
  if (nuevos.length === 0) return [...descartados];
  const todos = [...descartados.filter((d) => !nuevos.includes(d)), ...nuevos];
  return todos.slice(-MAXIMO_DESCARTADOS);
}

export function leerDescartados(guardado: unknown): string[] {
  if (!Array.isArray(guardado)) return [];
  return guardado.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(-MAXIMO_DESCARTADOS);
}
