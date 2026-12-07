// Crudo o cocido: los alimentos que cambian mucho de peso al cocinarse (más de ~15 %). Los cereales y las
// legumbres ganan agua (80 g de arroz crudo son ~225 g cocido); las carnes, los pescados, los mariscos, las
// verduras de hoja y los hongos la pierden. Las categorías y sus factores, con su fuente, están en
// data/factoresCoccion.json. La milanesa, la papa, el huevo, las frutas, el pan, los lácteos, las galletitas
// y las bebidas cambian poco: no se avisa.
import datos from '../../data/factoresCoccion.json';
import {
  ALIMENTOS_CASEROS,
  esPlato,
  PARES_CASEROS,
  textoBusqueda,
  type Alimento,
  type EstadoCoccion,
  type Nutrientes,
} from './alimentos';
import { gramosDe, LIMITES_CANTIDAD, type Cantidad } from './porciones';

export interface CategoriaCoccion {
  id: string;
  efecto: 'gana' | 'pierde';
  palabras: readonly string[];
  factor: number | null; // peso cocido / peso crudo; null: sin factor (sólo se pasa a la otra versión de la base)
}

export const FUENTE_FACTORES: string = datos.fuente;

export const CATEGORIAS_COCCION: readonly CategoriaCoccion[] = datos.categorias.map((c) => ({
  id: c.id,
  efecto: c.efecto === 'gana' ? 'gana' : 'pierde',
  palabras: c.palabras.map(textoBusqueda),
  factor: typeof c.factor === 'number' ? c.factor : null,
}));

// Platos, preparaciones y conservas: lo que se pesa ya está como se come ("Fideos con tuco", "Atún al
// natural", "Milanesa de pollo", "Filet rebozado"). "con piel" y "con hueso" sí son la carne sola.
const PREPARACION =
  /\b(con(?! (piel|hueso)\b)|tuco|salsas?|guisos?|estofados?|milanesas?|empanad[oa]s?|tartas?|pizzas?|sandwich|tostados?|rebozad[oa]s?|ensaladas?|sopas?|caldos?|natural|aceite|latas?|enlatad[oa]s?|rellen[oa]s?|ravioles|noquis|snacks?|chips|nuggets|medallon(es)?|bocaditos?|salchichas?)\b/;

const CRUDO = /\b(crud[oa]s?|sec[oa]s?|sin cocinar|en paquete)\b/;
const COCIDO =
  /\b(cocid[oa]s?|hervid[oa]s?|al horno|a la plancha|a la parrilla|grillad[oa]s?|asad[oa]s?|frit[oa]s?|saltead[oa]s?|al vapor)\b/;

// La categoría de un alimento por cómo empieza su nombre ("Arroz integral", "Bife de chorizo"); null si
// cambia poco al cocinarse o es una preparación.
export function categoriaCoccion(alimento: Alimento): CategoriaCoccion | null {
  if (esPlato(alimento)) return null;
  const nombre = textoBusqueda(alimento.nombre);
  if (PREPARACION.test(nombre)) return null;
  return (
    CATEGORIAS_COCCION.find((c) => c.palabras.some((p) => nombre === p || nombre.startsWith(`${p} `))) ?? null
  );
}

// Si sus valores son del alimento crudo o cocido: el que trae (las caseras), el que dice el nombre, o crudo
// si es envasado (la etiqueta de los fideos, el arroz o la carne es en crudo). null si no se sabe.
function estadoDe(alimento: Alimento): EstadoCoccion | null {
  if (alimento.estado) return alimento.estado;
  const nombre = textoBusqueda(alimento.nombre);
  if (COCIDO.test(nombre)) return 'cocido';
  if (CRUDO.test(nombre)) return 'crudo';
  return alimento.origen === 'envasado' ? 'crudo' : null;
}

export interface Coccion {
  categoria: CategoriaCoccion;
  estado: EstadoCoccion | null;
  // Un envasado que gana peso: la etiqueta es del producto en crudo, antes de hervirlo.
  etiquetaEnCrudo: boolean;
  // Mariscos: el hielo de los congelados pesa.
  consejoCongelados: boolean;
}

export function coccionDe(alimento: Alimento): Coccion | null {
  const categoria = categoriaCoccion(alimento);
  if (!categoria) return null;
  const estado = estadoDe(alimento);
  return {
    categoria,
    estado,
    etiquetaEnCrudo: alimento.origen === 'envasado' && categoria.efecto === 'gana' && estado === 'crudo',
    consejoCongelados: categoria.id === 'mariscos',
  };
}

export const otroEstado = (estado: EstadoCoccion): EstadoCoccion => (estado === 'crudo' ? 'cocido' : 'crudo');

// Lo que pesa en el otro estado: 80 g de arroz crudo → 224 g cocido (factor 2,8).
export function gramosEnOtroEstado(gramos: number, estado: EstadoCoccion, factor: number): number {
  return estado === 'crudo' ? gramos * factor : gramos / factor;
}

const SUFIJO = / \(pesado (crudo|cocido)\)$/;
const SUFIJO_ID = /~(crudo|cocido)$/;
const un = (x: number, max: number) => Math.min(max, Math.round(x * 10) / 10);

// El mismo alimento con los valores cada 100 g del otro estado, para cargar lo que se pesó tal cual: 100 g
// de arroz cocido son 100/2,8 g de crudo, así que 100 g de crudo tienen 2,8 veces lo de 100 g de cocido.
// Queda marcado como aproximado (origen 'estimado'), sin porciones (eran del otro estado).
export function convertirCoccion(alimento: Alimento, estado: EstadoCoccion, factor: number): Alimento {
  const destino = otroEstado(estado);
  const escala = destino === 'crudo' ? factor : 1 / factor;
  const valores: Nutrientes = {
    kcal: un(alimento.kcal * escala, 1000),
    proteinas: un(alimento.proteinas * escala, 100),
    carbos: un(alimento.carbos * escala, 100),
    grasas: un(alimento.grasas * escala, 100),
  };
  const base = alimento.nombre.replace(SUFIJO, '');
  const factorTexto = String(factor).replace('.', ',');
  return {
    id: `${alimento.id.replace(SUFIJO_ID, '')}~${destino}`,
    nombre: `${base} (pesado ${destino})`,
    origen: 'estimado',
    marca: alimento.marca,
    codigo: null,
    imagen: alimento.imagen,
    ...valores,
    porciones: [],
    fuente:
      `${alimento.fuente ? `${alimento.fuente}. ` : ''}Pasado de ${estado} a ${destino} con el factor de ` +
      `cocción de USDA (cocido = crudo × ${factorTexto})`,
    estado: destino,
  };
}

// Salió de convertir con el factor de cocción (ver convertirCoccion).
export const esConvertido = (alimento: Alimento) => SUFIJO_ID.test(alimento.id);

export interface OtraVersion {
  alimento: Alimento;
  estimado: boolean; // convertido con el factor (no es la otra versión de la base)
}

// "¿Lo pesaste crudo?": la otra versión de la base si la hay (el arroz crudo para el arroz cocido); si no,
// el mismo convertido con el factor de su categoría. null si no se sabe su estado o no hay cómo pasarlo.
export function otraVersion(
  alimento: Alimento,
  caseras: readonly Alimento[] = ALIMENTOS_CASEROS,
): OtraVersion | null {
  const coccion = coccionDe(alimento);
  if (!coccion?.estado) return null;
  const par = PARES_CASEROS.get(alimento.id);
  const casera = par ? caseras.find((c) => c.id === par) : undefined;
  if (casera) return { alimento: casera, estimado: false };
  if (coccion.categoria.factor === null) return null;
  return { alimento: convertirCoccion(alimento, coccion.estado, coccion.categoria.factor), estimado: true };
}

// Al pasar a la otra versión se mantiene lo que se pesó, en gramos (las porciones son de cada versión).
export function cantidadAlCambiar(alimento: Alimento, cantidad: Cantidad): Cantidad {
  const { min, max } = LIMITES_CANTIDAD.gramos;
  const gramos = Math.round(gramosDe(alimento, cantidad) * 10) / 10;
  return { modo: 'gramos', gramos: Math.min(max, Math.max(min, gramos)) };
}
