// Foto de la tabla nutricional (POST /comida/tabla): cuando un producto no está, la IA lee la etiqueta y la API
// devuelve los valores cada 100 g (o 100 ml). Acá se lee esa respuesta, se pasa al formulario de "Crear alimento"
// y se revisa si los valores son creíbles (4-4-9 ±15 % y rangos) antes de que el usuario los confirme.
// Funciones puras.
import { ErrorApi } from '../api';
import type { Alimento } from './alimentos';
import { kcalDeMacros, MAXIMO_KCAL, revisarGenerico } from './plausibilidad';
import type { BorradorAlimento } from './propios';
import type { TablaFoto } from './respuestaTabla';

export { leerRespuestaTabla, type TablaFoto } from './respuestaTabla';

// Con coma, como se escribe acá: 19.2 → "19,2".
const escribir = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

// El formulario con lo que leyó la IA, siempre "cada 100". El nombre y la marca que ya estaban (lo buscado o lo
// de Open Food Facts) se respetan; el código de barras no se toca.
export function borradorDesdeTabla(tabla: TablaFoto, actual: BorradorAlimento): BorradorAlimento {
  return {
    ...actual,
    nombre: actual.nombre.trim() || tabla.nombre,
    marca: actual.marca.trim() || tabla.marca,
    base: '100g',
    unidadPorcion: tabla.unidad,
    porcionGramos: tabla.porcion === null ? actual.porcionGramos : escribir(tabla.porcion),
    kcal: String(Math.round(tabla.kcal)),
    proteinas: escribir(tabla.proteinas),
    carbos: escribir(tabla.carbos),
    grasas: escribir(tabla.grasas),
  };
}

// Qué decir de cómo se leyó: si la etiqueta era por porción, que se pasó a 100.
export function textoLeido(tabla: TablaFoto): string {
  const cada100 = `cada 100 ${tabla.unidad}`;
  if (tabla.base === 'porcion' && tabla.porcion !== null) {
    return `La etiqueta era por porción de ${escribir(tabla.porcion)} ${tabla.unidad}: la pasamos a ${cada100}. Revisá los valores con la etiqueta antes de crearlo.`;
  }
  return `Copiamos los valores ${cada100}. Revisá que coincidan con la etiqueta antes de crearlo.`;
}

// Si los valores (cada 100) no son creíbles, por qué, para que el usuario los revise. null si están bien.
// Los mismos chequeos que los productos de Open Food Facts: que las kcal cierren con los macros (4-4-9, ±15 %),
// que los macros no pasen de 100 g y que no haya más de 900 kcal cada 100.
export function avisoValores(alimento: Pick<Alimento, 'kcal' | 'proteinas' | 'carbos' | 'grasas'>): string | null {
  const revision = revisarGenerico(alimento);
  if (revision.ok) return null;
  switch (revision.tipo) {
    case 'cierre':
      return `Las calorías no cierran con los macros: con esas proteínas, carbos y grasas serían unas ${Math.round(kcalDeMacros(alimento))} kcal, no ${Math.round(alimento.kcal)}. Revisá los números con la etiqueta.`;
    case 'macros':
      return 'Proteínas, carbos y grasas suman más de 100 g cada 100: revisá los números con la etiqueta.';
    case 'rango':
      return `Más de ${MAXIMO_KCAL} kcal cada 100 es demasiado: revisá las calorías con la etiqueta.`;
    default:
      return null; // faltan valores: lo marca el formulario
  }
}

// ── Errores ──

export const SIN_TABLA =
  'No pudimos leer la tabla nutricional. Probá con otra foto, de cerca, derecha y con buena luz, o cargá los valores a mano.';
const PROBA_DE_NUEVO = 'No pudimos leer la foto. Revisá tu conexión y probá de nuevo.';
const FALLO = 'No pudimos leer la foto. Probá de nuevo en un momento.';

// Qué mostrar si falla el pedido (como errorFoto, de la foto del plato).
export function errorTabla(error: unknown): string {
  if (!(error instanceof ErrorApi)) return FALLO;
  switch (error.tipo) {
    case 'limite': // 429: "Llegaste al límite de 10 fotos por hoy…"
    case 'no-disponible':
    case 'sin-url':
      return error.message;
    case 'red':
    case 'tiempo':
      return PROBA_DE_NUEVO;
    case 'pedido':
      return error.status === 422 ? SIN_TABLA : 'No pudimos leer la foto. Probá con otra.';
    default:
      return FALLO;
  }
}
