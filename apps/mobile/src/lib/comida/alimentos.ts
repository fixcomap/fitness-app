// Alimentos: las comidas caseras (JSON local con valores de USDA FoodData Central) y los
// productos envasados de Open Food Facts. Los valores son siempre cada 100 g.
import caseras from '../../data/alimentosCaseros.json';
import { leerModificado } from '../modificado';

export interface Nutrientes {
  kcal: number;
  proteinas: number; // gramos
  carbos: number;
  grasas: number;
}

// Una unidad del alimento: "1 empanada ≈ 90 g".
export interface Porcion {
  nombre: string; // singular: "empanada"
  plural: string; // "empanadas"
  gramos: number;
  estimada: boolean; // true: estimación nuestra; false: la declara el fabricante
}

// propio: lo creó el usuario. estimado: lo estimó el coach porque no estaba en la base (valores aproximados).
// manual: cargado a mano con "Agregar manual" sin guardarlo en mis alimentos (queda sólo en ese día).
// plato: un plato compuesto (la hamburguesa de la foto), con sus ingredientes; sus valores salen de ellos.
export type OrigenAlimento = 'casera' | 'envasado' | 'propio' | 'estimado' | 'manual' | 'plato';
const ORIGENES: readonly OrigenAlimento[] = ['casera', 'envasado', 'propio', 'estimado', 'manual', 'plato'];

// Un ingrediente de un plato: un alimento (nunca otro plato) y cuántos gramos lleva.
export interface Ingrediente {
  alimento: Alimento;
  gramos: number;
}

export interface Alimento extends Nutrientes {
  id: string; // "casera:milanesa-carne-horno", "off:7790040613607", "propio:…" o "estimado:…"
  nombre: string;
  origen: OrigenAlimento;
  marca: string | null;
  codigo: string | null; // código de barras (envasados)
  imagen: string | null;
  porciones: Porcion[];
  fuente: string; // de dónde salen los valores
  ingredientes?: Ingrediente[]; // sólo en los platos (origen 'plato'), al menos uno
  // Gramos por ml, si se conoce (aceite 0,92; miel 1,4): para pasar cucharadas, tazas y vasos a gramos.
  densidad?: number;
  liquido?: true; // se puede cargar en ml y L (leche, jugo, aceite…); siempre con densidad
  // Otros nombres con que se lo busca ("coca", "7up"). Sólo para buscar: no se guardan con el alimento.
  sinonimos?: readonly string[];
  // Si los valores son del alimento crudo o cocido: sólo en los que cambian mucho de peso al cocinarse
  // (ver coccion.ts). Las caseras lo traen de la base; en los demás se deduce del nombre.
  estado?: EstadoCoccion;
  modificado?: string; // ISO: la última vez que se cambió (los propios y favoritos van a la copia en la nube)
}

export type EstadoCoccion = 'crudo' | 'cocido';

// La densidad que se acepta, en g/ml: de la avena (0,35) a la miel (1,4), con margen.
export const LIMITES_DENSIDAD = { min: 0.1, max: 2 } as const;

export type Plato = Alimento & { ingredientes: Ingrediente[] };

interface CaseraJson {
  id: string;
  nombre: string;
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
  porciones: Porcion[];
  densidad?: number;
  liquido?: boolean;
  sinonimos?: string[];
  estado?: string;
  par?: string; // el id de la otra versión (cruda o cocida)
  fuente: { base: string; equivalente: boolean; alimentos: { fdcId: number; descripcion: string }[] };
}

function alimentoCasero(c: CaseraJson): Alimento {
  const descripciones = c.fuente.alimentos.map((a) => `${a.descripcion} (FDC ${a.fdcId})`).join(' + ');
  return {
    id: `casera:${c.id}`,
    nombre: c.nombre,
    origen: 'casera',
    marca: null,
    codigo: null,
    imagen: null,
    kcal: c.kcal,
    proteinas: c.proteinas,
    carbos: c.carbos,
    grasas: c.grasas,
    porciones: c.porciones,
    fuente: `${c.fuente.base}${c.fuente.equivalente ? ', alimento equivalente' : ''}: ${descripciones}`,
    ...densidadYLiquido(c.densidad, c.liquido),
    ...(c.sinonimos?.length ? { sinonimos: c.sinonimos } : {}),
    ...estadoValido(c.estado),
  };
}

// Sólo los campos que valen: una densidad fuera de rango no se usa, y sin densidad no es líquido.
function densidadYLiquido(densidad: unknown, liquido: unknown): Pick<Alimento, 'densidad' | 'liquido'> {
  // Sin esNumero: esto corre al armar ALIMENTOS_CASEROS, antes de que esté definida.
  const valida =
    typeof densidad === 'number' && densidad >= LIMITES_DENSIDAD.min && densidad <= LIMITES_DENSIDAD.max;
  if (!valida) return {};
  return liquido === true ? { densidad, liquido: true } : { densidad };
}

function estadoValido(estado: unknown): Pick<Alimento, 'estado'> {
  return estado === 'crudo' || estado === 'cocido' ? { estado } : {};
}

// Los ids de las caseras ("casera:arroz") y el de su otra versión ("casera:arroz-crudo").
export const PARES_CASEROS: ReadonlyMap<string, string> = new Map(
  (caseras as CaseraJson[]).flatMap((c) => (c.par ? [[`casera:${c.id}`, `casera:${c.par}`] as const] : [])),
);

export const ALIMENTOS_CASEROS: readonly Alimento[] = (caseras as CaseraJson[]).map(alimentoCasero);

// "Milanesa" → "milanesa"; "Ñoquis" → "noquis". Para buscar sin importar tildes ni mayúsculas.
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Para comparar al buscar: además de tildes y mayúsculas, sin guiones ni signos ("Coca-Cola" = "coca cola").
export function textoBusqueda(texto: string): string {
  return normalizar(texto.replace(/[-‐–—_/.,;:+'’"´`()]+/g, ' '));
}

// Qué tan bien coincide un alimento con lo buscado: 0 si el nombre o un sinónimo es exactamente eso (también
// sin espacios: "7 up" = "7up"), 1 si alguno empieza con eso, 2 si tiene todas las palabras (en el nombre, la
// marca o los sinónimos), null si no coincide.
export function coincidencia(alimento: Alimento, consulta: string): 0 | 1 | 2 | null {
  const buscado = textoBusqueda(consulta);
  if (!buscado) return null;
  const nombres = [alimento.nombre, ...(alimento.sinonimos ?? [])].map(textoBusqueda);
  const junto = buscado.replace(/ /g, '');
  if (nombres.some((n) => n === buscado || n.replace(/ /g, '') === junto)) return 0;
  if (nombres.some((n) => n.startsWith(buscado))) return 1;
  const todo = ` ${[...nombres, textoBusqueda(alimento.marca ?? '')].join(' ')}`;
  return buscado.split(' ').every((p) => todo.includes(p)) ? 2 : null;
}

// Los alimentos que coinciden con lo buscado, lo más parecido arriba (ver coincidencia). Entre los que
// coinciden bien (exacto o empieza con eso), primero los creados por el usuario (si lo creó, es lo que busca)
// y los de marca antes que las caseras ("coca": la Coca-Cola y la Coca-Cola Zero antes que la gaseosa cola
// promedio). Si empatan, por dónde aparece la primera palabra en el nombre y por nombre.
export function buscarAlimentos(texto: string, alimentos: readonly Alimento[], limite = Infinity): Alimento[] {
  const consulta = textoBusqueda(texto);
  if (!consulta) return [];
  const primera = consulta.split(' ')[0];
  const posicion = (nombre: string) => {
    const i = nombre.indexOf(primera);
    return i < 0 ? Infinity : i;
  };
  const grupo = (a: Alimento) => (a.origen === 'propio' ? 0 : a.origen === 'casera' ? 2 : 1);
  return alimentos
    .map((a) => ({ a, nombre: textoBusqueda(a.nombre), rango: coincidencia(a, consulta) }))
    .filter((x): x is { a: Alimento; nombre: string; rango: 0 | 1 | 2 } => x.rango !== null)
    .sort(
      (x, y) =>
        Number(x.rango === 2) - Number(y.rango === 2) ||
        grupo(x.a) - grupo(y.a) ||
        x.rango - y.rango ||
        posicion(x.nombre) - posicion(y.nombre) ||
        x.nombre.localeCompare(y.nombre),
    )
    .slice(0, limite)
    .map(({ a }) => a);
}

// Lo que se guarda de un alimento (en el diario, en los productos usados): sin sus sinónimos, que son sólo
// para buscar.
export function sinSinonimos(alimento: Alimento): Alimento {
  if (!alimento.sinonimos) return alimento;
  const { sinonimos: _, ...resto } = alimento;
  return resto;
}

// Las caseras que coinciden con lo buscado (ver buscarAlimentos).
export function buscarCaseras(
  texto: string,
  alimentos: readonly Alimento[] = ALIMENTOS_CASEROS,
  limite = 30,
): Alimento[] {
  return buscarAlimentos(texto, alimentos, limite);
}

// Sus valores son una estimación (del coach), no de una base: el diario lo marca "aproximado".
export function esAproximado(a: Alimento): boolean {
  return a.origen === 'estimado';
}

export function esPlato(a: Alimento): a is Plato {
  return a.origen === 'plato' && Array.isArray(a.ingredientes) && a.ingredientes.length > 0;
}

// Los gramos que pesa un plato: la suma de sus ingredientes.
export function gramosPlato(ingredientes: readonly Ingrediente[]): number {
  return Math.round(ingredientes.reduce((total, i) => total + i.gramos, 0) * 10) / 10;
}

// Un plato pesa como mucho lo mismo que se puede cargar de un alimento (LIMITES_CANTIDAD.gramos.max).
export const MAXIMO_GRAMOS_PLATO = 2000;

// Los valores cada 100 g de un plato: lo que suman sus ingredientes, repartido en lo que pesa.
export function valoresPlato(ingredientes: readonly Ingrediente[]): Nutrientes {
  const gramos = ingredientes.reduce((total, i) => total + i.gramos, 0);
  const cada100 = (campo: keyof Nutrientes) =>
    gramos > 0 ? Math.round((ingredientes.reduce((t, i) => t + i.alimento[campo] * i.gramos, 0) / gramos) * 100) / 100 : 0;
  return { kcal: cada100('kcal'), proteinas: cada100('proteinas'), carbos: cada100('carbos'), grasas: cada100('grasas') };
}

// Un plato con sus ingredientes: los valores cada 100 g se calculan de ellos. Se carga en gramos (sin porciones).
export function crearPlato(datos: { id: string; nombre: string; fuente: string; ingredientes: Ingrediente[] }): Plato {
  return {
    id: datos.id,
    nombre: datos.nombre,
    origen: 'plato',
    marca: null,
    codigo: null,
    imagen: null,
    ...valoresPlato(datos.ingredientes),
    porciones: [],
    fuente: datos.fuente,
    ingredientes: datos.ingredientes,
  };
}

// El mismo plato con otro peso: todos los ingredientes en proporción (el − y + del plato). Cada
// ingrediente con un decimal y al menos 1 g, así que la suma puede quedar apenas distinta de lo pedido.
// Lo menos que puede pesar un plato: 1 g por ingrediente.
export const minimoGramosPlato = (plato: Plato) => plato.ingredientes.length;

// Los ingredientes suman exactamente `gramos` (entre el mínimo y el máximo del plato): cada uno se escala y
// se redondea a 0,1 g, con al menos 1 g, y lo que sobra o falta del redondeo va al ingrediente más grande.
// Así el − y el + parten siempre de un número redondo (200 → 195 → 190, no 190,2).
export function escalarPlato(plato: Plato, gramos: number): Plato {
  // En décimas de gramo, para que las cuentas sean exactas.
  const objetivo = Math.round(Math.min(MAXIMO_GRAMOS_PLATO, Math.max(minimoGramosPlato(plato), gramos)) * 10);
  const actual = gramosPlato(plato.ingredientes) * 10;
  const decimas = plato.ingredientes.map((i) => Math.max(10, Math.round((i.gramos * 10 * objetivo) / actual)));
  const mayor = decimas.indexOf(Math.max(...decimas));
  decimas[mayor] += objetivo - decimas.reduce((t, d) => t + d, 0);
  // Si al más grande no le alcanza (muchos ingredientes en el mínimo), el resto se descuenta de los demás.
  for (let k = 0; decimas[mayor] < 10 && k < decimas.length; k++) {
    if (k === mayor || decimas[k] <= 10) continue;
    const pasar = Math.min(decimas[k] - 10, 10 - decimas[mayor]);
    decimas[k] -= pasar;
    decimas[mayor] += pasar;
  }
  const ingredientes = plato.ingredientes.map((i, k) => ({ ...i, gramos: decimas[k] / 10 }));
  return crearPlato({ id: plato.id, nombre: plato.nombre, fuente: plato.fuente, ingredientes });
}

// ── Editar un plato (en la foto y en la hoja del diario) ──

// Los gramos de un ingrediente: de 1 g a lo que puede pesar un plato.
const gramosIngrediente = (gramos: number) => Math.min(MAXIMO_GRAMOS_PLATO, Math.max(1, gramos));

// El plato con otros ingredientes. null si no queda ninguno (el plato se va); si pesaría de más, no cambia.
export function platoConIngredientes(plato: Plato, ingredientes: readonly Ingrediente[]): Plato | null {
  if (ingredientes.length === 0) return null;
  if (gramosPlato(ingredientes) > MAXIMO_GRAMOS_PLATO) return plato;
  return crearPlato({ id: plato.id, nombre: plato.nombre, fuente: plato.fuente, ingredientes: [...ingredientes] });
}

export function cambiarGramosIngrediente(plato: Plato, indice: number, gramos: number): Plato {
  if (!plato.ingredientes[indice]) return plato;
  const ingredientes = plato.ingredientes.map((x, k) => (k === indice ? { ...x, gramos: gramosIngrediente(gramos) } : x));
  return platoConIngredientes(plato, ingredientes) ?? plato;
}

export function quitarIngredienteDe(plato: Plato, indice: number): Plato | null {
  if (!plato.ingredientes[indice]) return plato;
  return platoConIngredientes(plato, plato.ingredientes.filter((_, k) => k !== indice));
}

// "+ Agregar ingrediente": va al final. Un plato no puede ser ingrediente de otro.
export function agregarIngredienteA(plato: Plato, alimento: Alimento, gramos: number): Plato {
  if (alimento.origen === 'plato') return plato;
  const ingredientes = [...plato.ingredientes, { alimento, gramos: gramosIngrediente(gramos) }];
  return platoConIngredientes(plato, ingredientes) ?? plato;
}

// Corregir los valores de un ingrediente aproximado: cambia en el plato, que se recalcula.
export function corregirIngredienteDe(plato: Plato, alimentoId: string, valores: Nutrientes, fuente: string): Plato {
  if (!plato.ingredientes.some((i) => i.alimento.id === alimentoId && esAproximado(i.alimento))) return plato;
  const ingredientes = plato.ingredientes.map((i) =>
    i.alimento.id === alimentoId && esAproximado(i.alimento) ? { ...i, alimento: { ...i.alimento, ...valores, fuente } } : i,
  );
  return platoConIngredientes(plato, ingredientes) ?? plato;
}

// Si el plato de la hoja tiene cambios sin guardar respecto del cargado: otros ingredientes u otros gramos.
// Corregir valores no cuenta: eso se guarda al toque.
export function platoCambiado(guardado: Alimento, editado: Alimento): boolean {
  if (!esPlato(guardado) || !esPlato(editado)) return false;
  if (guardado.ingredientes.length !== editado.ingredientes.length) return true;
  return guardado.ingredientes.some(
    (g, k) => g.alimento.id !== editado.ingredientes[k].alimento.id || g.gramos !== editado.ingredientes[k].gramos,
  );
}

// Un plato con algún ingrediente aproximado: el diario lo marca "aproximado".
export function tieneIngredientesAproximados(a: Alimento): boolean {
  return esPlato(a) && a.ingredientes.some((i) => esAproximado(i.alimento));
}

// Cargado a mano sólo para un día: no es un alimento para volver a elegir.
export function esManual(a: Alimento): boolean {
  return a.origen === 'manual';
}

// "Casera · 245 kcal / 100 g", "Arcor · 443 kcal / 100 g", "Aproximado · 300 kcal / 100 g",
// "Cargado a mano · 380 kcal / 100 g" o "Plato con 5 ingredientes · 247 kcal / 100 g". Los líquidos, cada
// 100 ml (con su densidad: la leche entera, 61 kcal / 100 g, son 63 kcal / 100 ml).
export function subtituloAlimento(a: Alimento): string {
  const origen =
    a.origen === 'casera'
      ? 'Casera'
      : a.origen === 'estimado'
        ? 'Aproximado'
      : a.origen === 'manual'
        ? 'Cargado a mano'
      : a.origen === 'plato'
        ? `Plato con ${a.ingredientes?.length ?? 0} ingrediente${a.ingredientes?.length === 1 ? '' : 's'}`
      : a.origen === 'propio'
        ? a.marca
          ? `${a.marca} · creado por vos`
          : 'Creado por vos'
        : (a.marca ?? 'Envasado');
  if (a.liquido) return `${origen} · ${Math.round(a.kcal * (a.densidad ?? 1))} kcal / 100 ml`;
  return `${origen} · ${Math.round(a.kcal)} kcal / 100 g`;
}

// ── Validación de lo guardado ──

const esTexto = (x: unknown): x is string => typeof x === 'string';
const esNumero = (x: unknown, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max;

function leerPorcion(x: unknown): Porcion | null {
  if (typeof x !== 'object' || x === null) return null;
  const p = x as Record<string, unknown>;
  if (!esTexto(p.nombre) || !esTexto(p.plural) || !esNumero(p.gramos, 5000) || p.gramos === 0) return null;
  return { nombre: p.nombre, plural: p.plural, gramos: p.gramos, estimada: p.estimada !== false };
}

// Un ingrediente guardado: un alimento válido que no sea otro plato y sus gramos.
function leerIngrediente(x: unknown): Ingrediente | null {
  if (typeof x !== 'object' || x === null) return null;
  const i = x as Record<string, unknown>;
  const alimento = leerAlimento(i.alimento);
  if (!alimento || alimento.origen === 'plato' || !esNumero(i.gramos, MAXIMO_GRAMOS_PLATO) || i.gramos === 0) return null;
  return { alimento, gramos: i.gramos };
}

// Los ingredientes de un plato guardado, o null si falta alguno, alguno es inválido o el plato pesa de más.
function leerIngredientes(x: unknown): Ingrediente[] | null {
  if (!Array.isArray(x) || x.length === 0) return null;
  const ingredientes = x.map(leerIngrediente);
  if (ingredientes.some((i) => i === null)) return null;
  const validos = ingredientes as Ingrediente[];
  const gramos = gramosPlato(validos);
  return gramos >= 1 && gramos <= MAXIMO_GRAMOS_PLATO ? validos : null;
}

export function leerAlimento(x: unknown): Alimento | null {
  if (typeof x !== 'object' || x === null) return null;
  const a = x as Record<string, unknown>;
  if (!esTexto(a.id) || !esTexto(a.nombre) || !a.nombre.trim()) return null;
  if (!ORIGENES.includes(a.origen as OrigenAlimento)) return null;
  if (!esNumero(a.kcal, 1000) || !esNumero(a.proteinas, 100) || !esNumero(a.carbos, 100) || !esNumero(a.grasas, 100)) {
    return null;
  }
  const porciones = Array.isArray(a.porciones) ? a.porciones.map(leerPorcion) : [];
  if (porciones.some((p) => p === null)) return null;
  const fuente = esTexto(a.fuente) ? a.fuente : '';
  if (a.origen === 'plato') {
    // Los valores se recalculan de los ingredientes. Si se rompieron, queda un alimento aproximado con los
    // valores que tenía: lo cargado y los totales del día no cambian.
    const ingredientes = leerIngredientes(a.ingredientes);
    if (ingredientes) return { ...crearPlato({ id: a.id, nombre: a.nombre, fuente, ingredientes }), ...leerModificado(a.modificado) };
  }
  return {
    id: a.id,
    nombre: a.nombre,
    origen: a.origen === 'plato' ? 'estimado' : (a.origen as OrigenAlimento),
    marca: esTexto(a.marca) ? a.marca : null,
    codigo: esTexto(a.codigo) ? a.codigo : null,
    imagen: esTexto(a.imagen) ? a.imagen : null,
    kcal: a.kcal,
    proteinas: a.proteinas,
    carbos: a.carbos,
    grasas: a.grasas,
    porciones: porciones as Porcion[],
    fuente,
    ...densidadYLiquido(a.densidad, a.liquido),
    ...estadoValido(a.estado),
    ...leerModificado(a.modificado),
  };
}
