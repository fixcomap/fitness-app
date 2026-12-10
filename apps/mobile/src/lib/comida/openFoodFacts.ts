// Productos envasados de Open Food Facts (base pública, sin clave).
// Acá sólo se arman las direcciones y se leen las respuestas; el pedido está en clienteOff.ts.
import { buscarAlimentos, coincidencia, leerAlimento, sinSinonimos, normalizar, textoBusqueda, type Alimento, type Porcion } from './alimentos';
import { cierranLasKcal, kcalDeMacros, revisarValores, type CategoriaComun } from './plausibilidad';

// Lo pide su documentación: un User-Agent que identifique a la app.
export const USER_AGENT_OFF = 'UnaMas/0.1 (elias@fixcomap.com)';

const CAMPOS = [
  'code',
  'product_name',
  'product_name_es',
  'brands',
  'nutriments',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'quantity',
  'product_quantity_unit',
  'image_front_small_url',
  'categories_tags',
  'countries_tags',
  'nutrition_data_per',
  'nutrition_data_prepared_per',
].join(',');

// Código de barras: de 8 a 14 dígitos (EAN-8, UPC, EAN-13, GTIN-14).
export function codigoValido(texto: string): boolean {
  return /^\d{8,14}$/.test(texto.trim());
}

export function urlProducto(codigo: string): string {
  return `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codigo.trim())}.json?fields=${CAMPOS}`;
}

// La marca como la guarda Open Food Facts en brands: "La Serenísima" → "la-serenisima", "Lay's" → "lay-s".
export function etiquetaMarca(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const MAXIMO_PALABRAS = 5;

// La consulta de búsqueda. Como la búsqueda exige todas las palabras en el nombre, se busca
// también (con OR):
// - sin apóstrofos ni espacios: "lay's" → "lays";
// - como marca: brands:"lay-s";
// - partido en producto + marca: "manteca la serenisima" → manteca brands:"la-serenisima".
export function consultaBusqueda(texto: string): string {
  // Sin los caracteres que la búsqueda usa como operadores; en minúsculas, para que "or" no sea OR.
  const limpio = texto
    .toLowerCase()
    .replace(/["\\():*?~^[\]{}!+\-/<>=&|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpio) return '';
  // Con muchas palabras, partirla daría demasiadas combinaciones.
  const palabras = limpio.split(' ');
  const cortes = palabras.length <= MAXIMO_PALABRAS ? palabras.length : 1;
  const junto = limpio.replace(/['’\s]/g, '');
  const partes = new Set([`(${limpio})`]);
  if (junto && junto !== limpio) partes.add(`(${junto})`);
  for (const marca of [etiquetaMarca(limpio), etiquetaMarca(junto)]) if (marca) partes.add(`brands:"${marca}"`);
  for (let corte = 1; corte < cortes; corte++) {
    const antes = palabras.slice(0, corte).join(' ');
    const despues = palabras.slice(corte).join(' ');
    partes.add(`(${antes} brands:"${etiquetaMarca(despues)}")`);
    partes.add(`(${despues} brands:"${etiquetaMarca(antes)}")`);
  }
  return [...partes].join(' OR ');
}

// Búsqueda por texto (search-a-licious). Con soloArgentina, filtra los productos de Argentina.
export function urlBusqueda(texto: string, soloArgentina: boolean, cantidad = 20): string {
  const consulta = consultaBusqueda(texto);
  const q = soloArgentina ? `(${consulta}) AND countries:"en:argentina"` : consulta;
  return `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=${cantidad}&fields=${CAMPOS}`;
}

const numero = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);
const texto = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');

// "Arcor, Prestopronta" → "Arcor"; ["xx:bon-o-bon", "xx:Arcor"] → "Bon o bon".
export function leerMarca(brands: unknown): string | null {
  const primera = Array.isArray(brands) ? texto(brands[0]) : texto(brands).split(',')[0].trim();
  const limpia = primera
    .replace(/^[a-z]{2}:/, '')
    .replace(/-/g, ' ')
    .trim();
  return limpia ? limpia[0].toUpperCase() + limpia.slice(1) : null;
}

// La porción que declara el envase: "1 alfajor (40 g)" → 1 alfajor ≈ 40 g; "60.0g" → 1 porción ≈ 60 g.
export function leerPorcionOff(servingSize: unknown, servingQuantity: unknown): Porcion | null {
  const gramos = numero(typeof servingQuantity === 'string' ? Number(servingQuantity) : servingQuantity);
  if (gramos === null || gramos <= 0 || gramos > 2000) return null;
  const nombre = /^1\s+([a-záéíóúñü ]+?)\s*\(/i.exec(texto(servingSize))?.[1].toLowerCase();
  if (!nombre) return { nombre: 'porción', plural: 'porciones', gramos, estimada: false };
  return { nombre, plural: /[aeiou]$/.test(nombre) ? `${nombre}s` : `${nombre}es`, gramos, estimada: false };
}

// Unidades de volumen: ml, cl, dl, l (también "lt", "lts", "litro", "litros").
const VOLUMEN = /^(ml|cl|dl|l|lt|lts|litros?)$/i;
const CANTIDAD_EN_VOLUMEN = /\d+(?:[.,]\d+)?\s*(ml|cl|dl|l|lt|lts|litros?)\b/i;

// Categorías de Open Food Facts que son bebidas (y sus padres y variantes: en:colas está dentro de en:sodas).
const CATEGORIAS_BEBIDAS = [
  'en:beverages',
  'en:sodas',
  'en:waters',
  'en:flavored-waters',
  'en:juices',
  'en:fruit-juices',
  'en:nectars',
  'en:beers',
  'en:milks',
  'en:plant-based-milks',
  'en:drinkable-yogurts',
  'en:energy-drinks',
  'en:iced-teas',
];
// Lo que está en esas categorías pero no se toma así: leche en polvo, jugos en polvo, concentrados.
const NO_ES_LIQUIDO = /powder|dried|dehydrated|instant|concentrate/;

// Nombres de bebidas ("Coca", "Levité Pomelo", "Leche entera"), salvo que digan algo sólido ("Dulce de leche",
// "Galletitas de agua", "Yerba mate", "Té en saquitos").
const NOMBRE_BEBIDA =
  /\b(gaseosas?|coca|cocacola|cola|sodas?|aguas?|jugos?|nectar(es)?|cervezas?|levite|bebibles?|bebidas?|leches?|chocolatadas?|te|mate|energizantes?|isotonicas?)\b/;
const NOMBRE_SOLIDO =
  /\b(dulce de leche|chocolates? con leche|galletitas?|galletas?|alfajor(es)?|en polvo|helados?|quesos?|yogur(es)? firmes?|yerba|saquitos?)\b/;

export function esBebidaPorNombre(nombre: string): boolean {
  const t = textoBusqueda(nombre);
  return NOMBRE_BEBIDA.test(t) && !NOMBRE_SOLIDO.test(t);
}

// Un envasado guardado antes de que se detectaran bien las bebidas: si por el nombre es una, pasa a líquido
// (densidad 1: los valores de Open Food Facts de las bebidas son cada 100 ml). Así no depende de cuándo se
// guardó.
export function conLiquidoDetectado(alimento: Alimento): Alimento {
  if (alimento.origen !== 'envasado' || alimento.liquido || !esBebidaPorNombre(alimento.nombre)) return alimento;
  return { ...alimento, densidad: 1, liquido: true };
}

// Si el producto se toma en ml (una bebida, una leche, un aceite): por la unidad que declara Open Food
// Facts del envase o de la porción, por el texto del contenido ("1,5 L", "200 ml"), porque sus valores son
// cada 100 ml, porque es de una categoría de bebidas (y no en polvo ni concentrado) o por el nombre.
export function esLiquidoOff(producto: Record<string, unknown>): boolean {
  if (esBebidaPorNombre(texto(producto.product_name_es) || texto(producto.product_name))) return true;
  if (VOLUMEN.test(texto(producto.product_quantity_unit)) || VOLUMEN.test(texto(producto.serving_quantity_unit))) {
    return true;
  }
  if (CANTIDAD_EN_VOLUMEN.test(texto(producto.quantity))) return true;
  const por100ml = (x: unknown) => texto(x).toLowerCase().replace(/\s/g, '') === '100ml';
  if (por100ml(producto.nutrition_data_per) || por100ml(producto.nutrition_data_prepared_per)) return true;
  const tags = Array.isArray(producto.categories_tags)
    ? producto.categories_tags.filter((t): t is string => typeof t === 'string')
    : [];
  return tags.some((t) => CATEGORIAS_BEBIDAS.includes(t)) && !tags.some((t) => NO_ES_LIQUIDO.test(t));
}

// Hay nombres cargados con partes repetidas, separadas por guiones o barras: "Coca-Cola Zero - Coca Cola -
// Coca Cola" → "Coca-Cola Zero". Se saca cada parte cuyas palabras ya están en una anterior.
export function limpiarNombreOff(nombre: string): string {
  const partes = nombre
    .split(/\s+[-–—|/]\s+/)
    .map((parte) => parte.trim())
    .filter(Boolean);
  const quedan: string[] = [];
  for (const parte of partes) {
    const palabras = textoBusqueda(parte).split(' ');
    const repetida = quedan.some((anterior) => {
      const deAntes = new Set(textoBusqueda(anterior).split(' '));
      return palabras.every((w) => deAntes.has(w));
    });
    if (!repetida) quedan.push(parte);
  }
  return quedan.join(' - ');
}

// Un producto de Open Food Facts como alimento. null si no tiene nombre o no tiene kcal. Si viene en ml,
// es líquido con densidad 1: en las bebidas, Open Food Facts da los valores cada 100 ml, así que 100 ml
// cuentan como esos 100 (y la porción "200 ml", como 200 g).
export function alimentoDesdeOff(producto: unknown): Alimento | null {
  if (typeof producto !== 'object' || producto === null) return null;
  const p = producto as Record<string, unknown>;
  const codigo = texto(p.code);
  const nombre = limpiarNombreOff(texto(p.product_name_es) || texto(p.product_name));
  const n = (typeof p.nutriments === 'object' && p.nutriments !== null ? p.nutriments : {}) as Record<string, unknown>;
  const declaradas = numero(n['energy-kcal_100g']);
  if (!codigo || !nombre || declaradas === null) return null;
  const kcal = kcalCorregidas(declaradas, {
    proteinas: numero(n.proteins_100g) ?? 0,
    carbos: numero(n.carbohydrates_100g) ?? 0,
    grasas: numero(n.fat_100g) ?? 0,
    alcohol: numero(n.alcohol_100g) ?? undefined,
  });
  const porcion = leerPorcionOff(p.serving_size, p.serving_quantity);
  // Valida rangos (por ejemplo, macros de más de 100 g cada 100 g).
  return leerAlimento({
    id: `off:${codigo}`,
    nombre,
    origen: 'envasado',
    marca: leerMarca(p.brands),
    codigo,
    imagen: texto(p.image_front_small_url) || null,
    kcal: Math.round(kcal),
    proteinas: redondear(numero(n.proteins_100g) ?? 0),
    carbos: redondear(numero(n.carbohydrates_100g) ?? 0),
    grasas: redondear(numero(n.fat_100g) ?? 0),
    porciones: porcion ? [porcion] : [],
    fuente: 'Open Food Facts',
    ...(esLiquidoOff(p) && { densidad: 1, liquido: true }),
  });
}

const redondear = (x: number) => Math.round(x * 10) / 10;

export const KJ_POR_KCAL = 4.184;
// Con menos de esto por los macros no se puede saber si son kJ (casi no tiene kcal).
const MINIMO_KCAL_PARA_KJ = 10;

// Las kcal declaradas, o pasadas a kcal si cargaron los kJ como kcal: no cierran con los macros, pero
// divididas por 4,184 sí (una gaseosa de "180 kcal" con 10,6 g de azúcar son 43 kcal).
export function kcalCorregidas(
  kcal: number,
  macros: { proteinas: number; carbos: number; grasas: number; alcohol?: number },
): number {
  const valores = { kcal, ...macros };
  if (cierranLasKcal(valores) || kcalDeMacros(valores) < MINIMO_KCAL_PARA_KJ) return kcal;
  const enKcal = kcal / KJ_POR_KCAL;
  return cierranLasKcal({ ...valores, kcal: enKcal }) ? enKcal : kcal;
}

// La categoría de un producto, para saber si sus kcal son razonables: sólo las que se reconocen bien por las
// categorías de Open Food Facts (gaseosas y cervezas). Las zero, light o sin azúcar, por el nombre.
const ES_ZERO = /\b(zero|light|diet|sin azucar|sin azucares|free|cero)\b/;
const ES_SIN_ALCOHOL = /\b(sin alcohol|0 0|0 alc|00)\b/;
export function categoriaOff(categorias: unknown, nombre: string): CategoriaComun | undefined {
  const tags = Array.isArray(categorias) ? categorias.filter((t): t is string => typeof t === 'string') : [];
  const n = textoBusqueda(nombre);
  if (tags.includes('en:beers') && !tags.includes('en:non-alcoholic-beers') && !ES_SIN_ALCOHOL.test(n)) {
    return 'cerveza';
  }
  if (['en:sodas', 'en:colas', 'en:carbonated-soft-drinks'].some((t) => tags.includes(t))) {
    return ES_ZERO.test(n) || tags.includes('en:diet-sodas') ? 'gaseosa-zero' : 'gaseosa';
  }
  return undefined;
}

// Por qué los valores de un producto de la búsqueda son dudosos (no cierran con los macros, o son absurdos
// para su categoría), o null si son creíbles. El alimento ya viene con las kcal corregidas si eran kJ.
export function dudaOff(producto: Record<string, unknown>, alimento: Alimento): string | null {
  const n = (typeof producto.nutriments === 'object' && producto.nutriments !== null
    ? producto.nutriments
    : {}) as Record<string, unknown>;
  const revision = revisarValores(
    { ...alimento, alcohol: numero(n.alcohol_100g) ?? undefined },
    categoriaOff(producto.categories_tags, alimento.nombre),
  );
  return revision.ok ? null : revision.motivo;
}

// Si el nombre está en alfabeto latino: los de otros alfabetos (tailandés, chino, cirílico, árabe…) no se
// muestran. Cuenta letras: los números, signos y emojis no deciden.
export function esNombreLatino(nombre: string): boolean {
  let latinas = 0;
  let otras = 0;
  for (const letra of nombre) {
    const codigo = letra.codePointAt(0) ?? 0;
    if (/[A-Za-zÀ-ɏḀ-ỿ]/.test(letra)) latinas++;
    else if (codigo >= 0x0370 && codigo < 0x1f000 && !(codigo >= 0x2000 && codigo <= 0x2bff)) otras++;
  }
  return otras === 0 || latinas > otras;
}

// Un producto que está en Open Food Facts pero sin kcal (o con valores imposibles). No se
// esconde: se muestra para completarlo con los datos de la etiqueta.
export interface ProductoSinDatos {
  codigo: string;
  nombre: string; // puede venir vacío
  marca: string | null;
  imagen: string | null;
}

export function productoSinDatosDesdeOff(producto: unknown): ProductoSinDatos | null {
  if (typeof producto !== 'object' || producto === null) return null;
  const p = producto as Record<string, unknown>;
  const codigo = texto(p.code);
  if (!codigoValido(codigo)) return null;
  return {
    codigo,
    nombre: limpiarNombreOff(texto(p.product_name_es) || texto(p.product_name)),
    marca: leerMarca(p.brands),
    imagen: texto(p.image_front_small_url) || null,
  };
}

export type ResultadoCodigo =
  | { tipo: 'encontrado'; alimento: Alimento }
  | { tipo: 'no-encontrado' }
  | { tipo: 'sin-kcal'; producto: ProductoSinDatos };

// La respuesta de /api/v2/product/<codigo>.json.
export function leerRespuestaProducto(json: unknown): ResultadoCodigo {
  if (typeof json !== 'object' || json === null) return { tipo: 'no-encontrado' };
  const r = json as Record<string, unknown>;
  if (r.status !== 1 || typeof r.product !== 'object' || r.product === null) return { tipo: 'no-encontrado' };
  const producto = { code: r.code, ...(r.product as object) };
  const alimento = alimentoDesdeOff(producto);
  if (alimento) return { tipo: 'encontrado', alimento };
  const sinDatos = productoSinDatosDesdeOff(producto);
  return sinDatos ? { tipo: 'sin-kcal', producto: sinDatos } : { tipo: 'no-encontrado' };
}

export interface ResultadoBusquedaOff {
  alimentos: Alimento[]; // con kcal
  sinDatos: ProductoSinDatos[]; // con nombre pero sin kcal
  dudosos?: Alimento[]; // con kcal, pero que no cierran con los macros o son absurdas (ver dudaOff)
  deArgentina?: string[]; // códigos de los que se venden en Argentina (por sus países en Open Food Facts)
}

// Los códigos de barras que empiezan con 779 son de Argentina (prefijo GS1).
export const esCodigoArgentino = (codigo: string | null | undefined): boolean => /^779\d{10}$/.test(codigo ?? '');

export const BUSQUEDA_VACIA: ResultadoBusquedaOff = { alimentos: [], sinDatos: [], dudosos: [] };

// La respuesta de la búsqueda: los productos con kcal y, aparte, los que tienen nombre pero no kcal.
export function leerRespuestaBusqueda(json: unknown): ResultadoBusquedaOff {
  if (typeof json !== 'object' || json === null) return BUSQUEDA_VACIA;
  const hits = (json as Record<string, unknown>).hits;
  if (!Array.isArray(hits)) return BUSQUEDA_VACIA;
  const alimentos: Alimento[] = [];
  const sinDatos: ProductoSinDatos[] = [];
  const dudosos: Alimento[] = [];
  const deArgentina: string[] = [];
  for (const hit of hits) {
    const paises = (hit as Record<string, unknown>).countries_tags;
    const codigo = texto((hit as Record<string, unknown>).code);
    if (codigo && Array.isArray(paises) && paises.includes('en:argentina')) deArgentina.push(codigo);
    const alimento = alimentoDesdeOff(hit);
    const producto = alimento ? null : productoSinDatosDesdeOff(hit);
    // Los de otro alfabeto, afuera: no los va a buscar nadie que escriba en castellano.
    if (!esNombreLatino(alimento?.nombre ?? producto?.nombre ?? '')) continue;
    if (alimento) (dudaOff(hit as Record<string, unknown>, alimento) ? dudosos : alimentos).push(alimento);
    else if (producto?.nombre) sinDatos.push(producto);
  }
  return { alimentos, sinDatos, dudosos, deArgentina };
}

// dudoso: sus valores no cierran o son absurdos (se muestra detrás de "Ver más", marcado "datos dudosos").
export type ItemResultado =
  | { tipo: 'alimento'; alimento: Alimento; dudoso?: true }
  | { tipo: 'sin-datos'; producto: ProductoSinDatos };

export const claveItem = (item: ItemResultado) =>
  item.tipo === 'alimento' ? item.alimento.id : `sin-datos:${item.producto.codigo}`;

// Lo que muestra el buscador: la lista principal y, detrás de "Ver más", lo que no conviene mostrar arriba
// (los productos con datos dudosos y los sin datos).
export interface ResultadosBuscador {
  principales: ItemResultado[];
  mas: ItemResultado[];
  locales: number; // cuántos de los principales (los primeros) son locales; los demás, de internet
}

// Para agrupar repetidos: las palabras del nombre y de la marca, sin importar el orden, las mayúsculas ni los
// signos, y sin el tamaño del envase, palabras de relleno ("sabor a", "de") ni las que dicen que es la versión
// común ("original", "clásica"). "Sin azúcar" y "cero" son "zero".
const TAMANO_ENVASE = /\b\d+(?:[.,]\d+)?\s*(?:l|lt|lts|litros?|ml|cc|cl|g|gr|grs|kg)\b/gi;
const RELLENO = new Set(['sabor', 'sabores', 'a', 'al', 'de', 'del', 'la', 'el', 'los', 'las', 'x']);
const VERSION_COMUN = new Set(['original', 'originales', 'clasica', 'clasico', 'clasicas', 'clasicos', 'regular', 'tradicional']);
const palabrasDe = (texto: string): string[] =>
  textoBusqueda(texto.replace(TAMANO_ENVASE, ' '))
    .replace(/\bsin azucar(es)?\b/g, 'zero')
    .replace(/\bcero\b/g, 'zero')
    .split(' ')
    .filter((w) => w && !RELLENO.has(w) && !VERSION_COMUN.has(w));

export interface IdentidadProducto {
  nombre: string[];
  marca: string[];
}

export const identidadProducto = (nombre: string, marca: string | null | undefined): IdentidadProducto => ({
  nombre: palabrasDe(nombre),
  marca: palabrasDe(marca ?? ''),
});

const iguales = (a: readonly string[], b: readonly string[]) => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((w) => y.has(w));
};

// Cuántas palabras seguidas desde i forman la marca escrita junta ("coca cola" = "cocacola"); 0 si no.
const largoMarca = (palabras: readonly string[], i: number, marca: string): number => {
  let junto = '';
  for (let j = i; j < palabras.length && junto.length < marca.length; j++) {
    junto += palabras[j];
    if (junto === marca) return j - i + 1;
  }
  return 0;
};
const tieneMarca = (palabras: readonly string[], marca: string) =>
  palabras.some((_, i) => largoMarca(palabras, i, marca) > 0);

// El nombre sin la marca: ni escrita junta o separada ("Coca Cola", "Cocacola"), ni sus palabras sueltas, ni
// abreviada ("Coca" por Cocacola).
const sinMarcas = (nombre: readonly string[], marcas: readonly string[], palabrasMarca: ReadonlySet<string>) => {
  const quedan: string[] = [];
  for (let i = 0; i < nombre.length; i++) {
    const largo = Math.max(...marcas.map((m) => largoMarca(nombre, i, m)));
    if (largo > 0) {
      i += largo - 1;
      continue;
    }
    const w = nombre[i];
    if (palabrasMarca.has(w) || marcas.some((m) => w.length >= 4 && m.length > w.length && m.startsWith(w))) continue;
    quedan.push(w);
  }
  return quedan;
};

// Si son el mismo producto: misma marca, aunque esté escrita distinto ("Cocacola", "Coca Cola", "Coca-Cola"), o
// la marca de uno en el nombre del otro ("Levite Pomelo" de Levite y "Levite sabor a Pomelo" de Villa del
// Sur); y, sacando las marcas, el mismo nombre (el sabor o la variante: "Coca" de Cocacola es la Coca-Cola
// Sabor Original, pero no la Zero). Si uno no tiene marca, tienen que tener las mismas palabras ("coca-cola"
// sin marca y "Coca Cola" de Coca-Cola, sí; "Leche entera" sin marca y la de La Serenísima, no).
export function mismoProducto(a: IdentidadProducto, b: IdentidadProducto): boolean {
  const todoA = [...a.nombre, ...a.marca];
  const todoB = [...b.nombre, ...b.marca];
  if (a.marca.length === 0 || b.marca.length === 0) return iguales(todoA, todoB);
  const marcaA = a.marca.join('');
  const marcaB = b.marca.join('');
  if (marcaA !== marcaB && !tieneMarca(todoB, marcaA) && !tieneMarca(todoA, marcaB)) return false;
  const palabrasMarca = new Set([...a.marca, ...b.marca]);
  const marcas = [marcaA, marcaB];
  return iguales(sinMarcas(a.nombre, marcas, palabrasMarca), sinMarcas(b.nombre, marcas, palabrasMarca));
}

// Qué tan completa es la ficha de un envasado: con porción y con foto, mejor.
const completitud = (a: Alimento) => (a.porciones.length > 0 ? 2 : 0) + (a.imagen ? 1 : 0);

// Resultados del buscador: primero los locales (propios, caseras y comunes), después Argentina y después el
// resto del mundo. De Argentina es todo lo de su búsqueda y, de la del mundo, lo que se vende acá o tiene
// código argentino (si la búsqueda de Argentina falla o trae poco, igual quedan arriba). Sin repetir productos: por id, por código, ni por nombre y marca (de los repetidos queda
// el primero, con la ficha más completa). Los productos con datos dudosos y los sin datos van detrás de
// "Ver más", salvo que ya estén guardados (creados por el usuario o pedidos por código): entonces aparecen
// con sus datos.
// alFinal: los de la base de Open Food Facts de Argentina (offArgentina.ts), al final de todo y sólo si no están
// ya (ni por código ni por nombre y marca): nunca reemplazan a otro resultado ni se mezclan con los locales.
export function armarResultados(
  locales: readonly Alimento[],
  argentina: ResultadoBusquedaOff,
  mundo: ResultadoBusquedaOff,
  guardados: readonly Alimento[] = [],
  alFinal: readonly Alimento[] = [],
): ResultadosBuscador {
  const principales: ItemResultado[] = [];
  const mas: ItemResultado[] = [];
  const ids = new Set<string>();
  const codigos = new Set<string>();
  // Para cada nombre y marca, dónde está en principales (o -1 si es local: ése no se reemplaza).
  const vistos: { identidad: IdentidadProducto; lugar: number }[] = [];
  const repetido = (identidad: IdentidadProducto) => vistos.find((v) => mismoProducto(v.identidad, identidad));
  const agregarAlimento = (alimento: Alimento, local: boolean) => {
    if (ids.has(alimento.id) || (alimento.codigo && codigos.has(alimento.codigo))) return;
    ids.add(alimento.id);
    if (alimento.codigo) codigos.add(alimento.codigo);
    const identidad = identidadProducto(alimento.nombre, alimento.marca);
    const lugar = repetido(identidad)?.lugar;
    if (lugar !== undefined) {
      const actual = principales[lugar];
      if (lugar >= 0 && actual.tipo === 'alimento' && completitud(alimento) > completitud(actual.alimento)) {
        principales[lugar] = { tipo: 'alimento', alimento };
      }
      return;
    }
    vistos.push({ identidad, lugar: local ? -1 : principales.length });
    principales.push({ tipo: 'alimento', alimento });
  };
  const sinDatos: ProductoSinDatos[] = [];
  const agregarSinDatos = (producto: ProductoSinDatos) => {
    if (codigos.has(producto.codigo)) return;
    const guardado = buscarPorCodigo(guardados, producto.codigo);
    if (guardado) return agregarAlimento(guardado, false);
    codigos.add(producto.codigo);
    sinDatos.push(producto);
  };
  locales.forEach((a) => agregarAlimento(a, true));
  const cantidadLocales = principales.length;
  const deArgentina = new Set(mundo.deArgentina ?? []);
  const esDeAca = (codigo: string | null | undefined) =>
    esCodigoArgentino(codigo) || (codigo ? deArgentina.has(codigo) : false);
  const separar = <T extends { codigo?: string | null }>(lista: readonly T[] | undefined, aca: boolean) =>
    (lista ?? []).filter((x) => esDeAca(x.codigo) === aca);
  const local: ResultadoBusquedaOff = {
    alimentos: [...argentina.alimentos, ...separar(mundo.alimentos, true)],
    sinDatos: [...argentina.sinDatos, ...separar(mundo.sinDatos, true)],
    dudosos: [...(argentina.dudosos ?? []), ...separar(mundo.dudosos, true)],
  };
  const resto: ResultadoBusquedaOff = {
    alimentos: separar(mundo.alimentos, false),
    sinDatos: separar(mundo.sinDatos, false),
    dudosos: separar(mundo.dudosos, false),
  };
  for (const grupo of [local, resto]) {
    grupo.alimentos.forEach((a) => agregarAlimento(a, false));
    grupo.sinDatos.forEach(agregarSinDatos);
  }
  for (const alimento of alFinal) {
    if (ids.has(alimento.id) || (alimento.codigo && codigos.has(alimento.codigo))) continue;
    const identidad = identidadProducto(alimento.nombre, alimento.marca);
    if (repetido(identidad)) continue;
    ids.add(alimento.id);
    if (alimento.codigo) codigos.add(alimento.codigo);
    vistos.push({ identidad, lugar: -1 });
    principales.push({ tipo: 'alimento', alimento });
  }
  // Los dudosos y los sin datos, también sin repetir por nombre y marca (ni con lo que ya está arriba).
  for (const alimento of [...(local.dudosos ?? []), ...(resto.dudosos ?? [])]) {
    if (ids.has(alimento.id) || (alimento.codigo && codigos.has(alimento.codigo))) continue;
    const guardado = alimento.codigo ? buscarPorCodigo(guardados, alimento.codigo) : null;
    if (guardado) {
      agregarAlimento(guardado, false);
      continue;
    }
    const identidad = identidadProducto(alimento.nombre, alimento.marca);
    if (repetido(identidad)) continue;
    ids.add(alimento.id);
    if (alimento.codigo) codigos.add(alimento.codigo);
    vistos.push({ identidad, lugar: -1 });
    mas.push({ tipo: 'alimento', alimento, dudoso: true });
  }
  for (const producto of sinDatos) {
    if (producto.nombre) {
      const identidad = identidadProducto(producto.nombre, producto.marca);
      if (repetido(identidad)) continue;
      vistos.push({ identidad, lugar: -1 });
    }
    mas.push({ tipo: 'sin-datos', producto });
  }
  return { principales, mas, locales: cantidadLocales };
}

// Una fila de la lista del buscador: un resultado o un título.
export type FilaBuscador = ItemResultado | { tipo: 'titulo'; texto: string };

export const TITULO_OPEN_FOOD_FACTS = 'Más resultados (Open Food Facts)';

export const claveFila = (fila: FilaBuscador) => (fila.tipo === 'titulo' ? `titulo:${fila.texto}` : claveItem(fila));

// La lista del buscador: si ya hay resultados locales buenos (el nombre o un sinónimo es lo buscado o empieza
// con eso), los de Open Food Facts van abajo, bajo "Más resultados (Open Food Facts)", sin mezclarse. Con "Ver más",
// también lo que está detrás.
export function filasBuscador(resultados: ResultadosBuscador, consulta: string, verMas: boolean): FilaBuscador[] {
  const { principales, mas, locales } = resultados;
  const internet = [...principales.slice(locales), ...(verMas ? mas : [])];
  const buenos = principales
    .slice(0, locales)
    .some((item) => item.tipo === 'alimento' && (coincidencia(item.alimento, consulta) ?? 2) < 2);
  if (!buenos || internet.length === 0) return [...principales.slice(0, locales), ...internet];
  return [...principales.slice(0, locales), { tipo: 'titulo', texto: TITULO_OPEN_FOOD_FACTS }, ...internet];
}

// El botón de lo que está detrás de "Ver más": "Ver más (2 con datos dudosos, 1 sin datos)".
export function textoVerMas(mas: readonly ItemResultado[]): string {
  const dudosos = mas.filter((i) => i.tipo === 'alimento' && i.dudoso).length;
  const sinDatos = mas.filter((i) => i.tipo === 'sin-datos').length;
  const partes = [
    ...(dudosos > 0 ? [`${dudosos} con datos dudosos`] : []),
    ...(sinDatos > 0 ? [`${sinDatos} sin datos`] : []),
  ];
  return `Ver más (${partes.join(', ')})`;
}

// ── Productos ya usados (para escanear sin internet) ──

export const MAXIMO_PRODUCTOS_GUARDADOS = 200;

export function recordarProducto(guardados: readonly Alimento[], producto: Alimento): Alimento[] {
  return [conLiquidoDetectado(sinSinonimos(producto)), ...guardados.filter((a) => a.id !== producto.id)].slice(
    0,
    MAXIMO_PRODUCTOS_GUARDADOS,
  );
}

export function buscarPorCodigo(guardados: readonly Alimento[], codigo: string): Alimento | null {
  return guardados.find((a) => a.codigo === codigo.trim()) ?? null;
}

// Entre los guardados, los que coinciden (en el nombre o la marca), lo más parecido arriba (para buscar
// sin internet).
export function buscarGuardados(guardados: readonly Alimento[], consulta: string): Alimento[] {
  return buscarAlimentos(consulta, guardados);
}

export function leerProductosGuardados(datos: unknown): Alimento[] {
  if (!Array.isArray(datos)) return [];
  return datos
    .map(leerAlimento)
    .filter((a): a is Alimento => a !== null && a.origen === 'envasado')
    .map(conLiquidoDetectado)
    .slice(0, MAXIMO_PRODUCTOS_GUARDADOS);
}

// ── Límites de Open Food Facts ──
// Pide no hacer muchos pedidos seguidos: si corta, se espera un rato antes de volver a pedir,
// y lo ya pedido se guarda un tiempo en memoria.

export const NOMBRE_ERROR_LIMITE = 'ErrorLimiteOff';

export function errorLimite(): Error {
  const error = new Error('Open Food Facts recibió demasiados pedidos');
  error.name = NOMBRE_ERROR_LIMITE;
  return error;
}

export function esErrorLimite(error: unknown): boolean {
  return error instanceof Error && error.name === NOMBRE_ERROR_LIMITE;
}

// 429 (demasiados pedidos) o 503 (no da abasto); a veces corta con una página HTML en vez de JSON.
export function esRespuestaLimite(status: number, cuerpo: string): boolean {
  return status === 429 || status === 503 || cuerpo.trimStart().startsWith('<');
}

// Después de un corte, no se pide nada por este tiempo.
export const PAUSA_LIMITE_MS = 30 * 1000;

const HORA_MS = 60 * 60 * 1000;
// Lo encontrado vale un día; lo que no está o no tiene kcal, una hora (alguien lo puede completar).
export function duracionCacheCodigo(r: ResultadoCodigo): number {
  return r.tipo === 'encontrado' ? 24 * HORA_MS : HORA_MS;
}
export const DURACION_CACHE_BUSQUEDA_MS = 10 * 60 * 1000;
export const MAXIMO_CACHE = 100;

export type CacheOff<T> = ReadonlyMap<string, { valor: T; vence: number }>;

export function leerCache<T>(cache: CacheOff<T>, clave: string, ahora: number): T | undefined {
  const entrada = cache.get(clave);
  return entrada && entrada.vence > ahora ? entrada.valor : undefined;
}

// Agrega (o renueva) una entrada; si se pasa del máximo, saca las más viejas.
export function guardarCache<T>(cache: CacheOff<T>, clave: string, valor: T, vence: number): CacheOff<T> {
  const nuevo = new Map(cache);
  nuevo.delete(clave);
  nuevo.set(clave, { valor, vence });
  for (const vieja of nuevo.keys()) {
    if (nuevo.size <= MAXIMO_CACHE) break;
    nuevo.delete(vieja);
  }
  return nuevo;
}
