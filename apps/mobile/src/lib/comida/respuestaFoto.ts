// La respuesta de POST /comida/foto ({ items, total }), leída sin confiar en lo que llega.
// Aparte de fotoIa.ts para que el cliente de la API (api.ts) la use sin importar a quien lo importa.
// Funciones puras.

// Un ingrediente de un plato compuesto, con los valores de sus gramos (no por 100 g).
export interface IngredienteFoto {
  nombre: string;
  gramos: number;
  estado: 'crudo' | 'cocido' | 'no-aplica';
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
}

// Un alimento de la foto, con los valores de la porción que se ve (no por 100 g).
export interface ItemFoto {
  nombre: string;
  gramos: number;
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
  confianza: number; // de 0 a 1
  ingredientes?: IngredienteFoto[]; // sólo en un plato compuesto (la hamburguesa con pan)
}

const numero = (x: unknown, min: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= min;
const ESTADOS: readonly IngredienteFoto['estado'][] = ['crudo', 'cocido', 'no-aplica'];

function leerIngrediente(x: unknown): IngredienteFoto | null {
  if (!x || typeof x !== 'object') return null;
  const i = x as Record<string, unknown>;
  const nombre = typeof i.nombre === 'string' ? i.nombre.trim() : '';
  if (!nombre || !numero(i.gramos, 0) || i.gramos === 0) return null;
  if (!numero(i.kcal, 0) || !numero(i.proteinas, 0) || !numero(i.carbos, 0) || !numero(i.grasas, 0)) return null;
  const estado = ESTADOS.includes(i.estado as IngredienteFoto['estado']) ? (i.estado as IngredienteFoto['estado']) : 'no-aplica';
  return { nombre, gramos: i.gramos, estado, kcal: i.kcal, proteinas: i.proteinas, carbos: i.carbos, grasas: i.grasas };
}

// Los ingredientes, o ninguno si no vino la lista o alguno no se entiende (el plato queda entero).
function leerIngredientes(x: unknown): IngredienteFoto[] | undefined {
  if (!Array.isArray(x) || x.length === 0) return undefined;
  const ingredientes = x.map(leerIngrediente);
  return ingredientes.every((i) => i !== null) ? (ingredientes as IngredienteFoto[]) : undefined;
}

function leerItem(x: unknown): ItemFoto | null {
  if (!x || typeof x !== 'object') return null;
  const i = x as Record<string, unknown>;
  const nombre = typeof i.nombre === 'string' ? i.nombre.trim() : '';
  if (!nombre || !numero(i.gramos, 0) || i.gramos === 0) return null;
  if (!numero(i.kcal, 0) || !numero(i.proteinas, 0) || !numero(i.carbos, 0) || !numero(i.grasas, 0)) return null;
  const confianza = numero(i.confianza, 0) ? Math.min(i.confianza, 1) : 0;
  const ingredientes = leerIngredientes(i.ingredientes);
  return {
    nombre,
    gramos: i.gramos,
    kcal: i.kcal,
    proteinas: i.proteinas,
    carbos: i.carbos,
    grasas: i.grasas,
    confianza,
    ...(ingredientes && { ingredientes }),
  };
}

// Los alimentos de la respuesta ({ items, total }); los que no se entienden se saltean. null si no vino la
// lista. Una lista vacía es que no hay comida en la foto.
export function leerResultadoFoto(datos: unknown): ItemFoto[] | null {
  if (!datos || typeof datos !== 'object' || !Array.isArray((datos as { items?: unknown }).items)) return null;
  return (datos as { items: unknown[] }).items.map(leerItem).filter((i): i is ItemFoto => i !== null);
}
