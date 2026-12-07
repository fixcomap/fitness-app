// La sincronización del peso con Apple Salud, sobre una API de Salud que se recibe desde afuera (la real está
// en healthkit.ts): así se prueba sin el módulo nativo. Lo que decide qué entra y qué sale está en pesoSalud.ts.
//
// Sólo hace algo con el interruptor de Perfil prendido (activo). Apagado no lee ni escribe ni borra nada en
// Salud, y los pesos que ya se trajeron quedan en la app.
import { DIAS_ATRAS_PARA_ANOTAR, type RegistroPeso } from '../peso';
import type { CambiosSalud, MuestraPeso } from './pesoSalud';

// Lo que se usa de Salud para el peso (HKQuantityTypeIdentifierBodyMass, en kg).
export interface ApiPesoSalud {
  disponible(): Promise<boolean>;
  pedirPermiso(): Promise<boolean>; // leer y escribir el peso, nada más
  leer(desde: Date): Promise<MuestraPeso[]>;
  escribir(kg: number, medido: Date): Promise<string | null>; // el id que le dio Salud
  borrar(uuid: string): Promise<void>;
}

export type ResultadoActivar = 'activo' | 'no-disponible';

// Al prender el interruptor: si hay Salud, pide el permiso (iOS no dice si lo dieron: si no, no se lee nada).
export async function activarPesoEnSalud(api: ApiPesoSalud | null): Promise<ResultadoActivar> {
  if (!api) return 'no-disponible';
  try {
    if (!(await api.disponible())) return 'no-disponible';
    await api.pedirPermiso();
    return 'activo';
  } catch {
    return 'no-disponible';
  }
}

// Desde cuándo se traen pesos de Salud: lo mismo que se puede anotar a mano (2 años).
export function desdeParaLeer(ahora: Date): Date {
  return new Date(ahora.getTime() - DIAS_ATRAS_PARA_ANOTAR * 86_400_000);
}

// Trae los pesos de Salud y los combina con los de la app. Apagado (o sin Salud), no lee nada.
export async function traerPesosDeSalud(
  api: ApiPesoSalud | null,
  activo: boolean,
  ahora: Date,
): Promise<MuestraPeso[] | null> {
  if (!api || !activo) return null;
  try {
    return await api.leer(desdeParaLeer(ahora));
  } catch {
    return null;
  }
}

// Lo escrito en Salud: el peso de la app y el id que le dio Salud.
export interface Escrito {
  registro: RegistroPeso;
  uuid: string;
}

// Hace en Salud lo que cambió entre dos versiones de los pesos. Apagado (o sin Salud), no toca nada. Si algo
// falla (sin permiso, Salud no responde) se sigue con lo demás: la app no depende de Salud.
export async function mandarCambiosASalud(
  api: ApiPesoSalud | null,
  activo: boolean,
  cambios: Pick<CambiosSalud, 'escribir' | 'borrar'>,
): Promise<Escrito[]> {
  if (!api || !activo) return [];
  for (const uuid of cambios.borrar) {
    await api.borrar(uuid).catch(() => {});
  }
  const escritos: Escrito[] = [];
  for (const registro of cambios.escribir) {
    const uuid = await api.escribir(registro.kg, new Date(registro.medido)).catch(() => null);
    if (uuid) escritos.push({ registro, uuid });
  }
  return escritos;
}

