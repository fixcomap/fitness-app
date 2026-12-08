// La respuesta de POST /comida/tabla ({ tabla }), leída sin confiar en lo que llega.
// Aparte de tablaFoto.ts para que el cliente de la API (api.ts) la use sin importar a quien lo importa.
// Funciones puras.
import type { UnidadPorcion } from './propios';

// Lo que leyó la IA, con los valores cada 100 g o 100 ml (unidad).
export interface TablaFoto {
  nombre: string;
  marca: string;
  unidad: UnidadPorcion;
  base: 'cada100' | 'porcion'; // cómo venía la etiqueta (si era por porción, la API ya la pasó a 100)
  porcion: number | null; // g o ml de la porción, si la etiqueta lo dice
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
}

const numero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const texto = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

// La respuesta ({ tabla }), leída sin confiar en lo que llega. undefined si no tiene forma; null si la IA no
// encontró una tabla que se pudiera leer.
export function leerRespuestaTabla(datos: unknown): TablaFoto | null | undefined {
  if (!datos || typeof datos !== 'object' || !('tabla' in datos)) return undefined;
  const t = (datos as { tabla: unknown }).tabla;
  if (t === null) return null;
  if (!t || typeof t !== 'object') return undefined;
  const x = t as Record<string, unknown>;
  if (x.unidad !== 'g' && x.unidad !== 'ml') return undefined;
  if (x.base !== 'cada100' && x.base !== 'porcion') return undefined;
  if (!numero(x.kcal) || !numero(x.proteinas) || !numero(x.carbos) || !numero(x.grasas)) return undefined;
  const porcion = numero(x.porcion) && x.porcion > 0 ? x.porcion : null;
  return {
    nombre: texto(x.nombre),
    marca: texto(x.marca),
    unidad: x.unidad,
    base: x.base,
    porcion,
    kcal: x.kcal,
    proteinas: x.proteinas,
    carbos: x.carbos,
    grasas: x.grasas,
  };
}
