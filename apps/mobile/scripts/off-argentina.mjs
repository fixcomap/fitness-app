// Arma la base de Open Food Facts de Argentina: los productos con país Argentina cuyos valores son creíbles,
// para el código de barras sin conexión y para el final de los resultados del buscador (src/data/offArgentina.json).
// Uso: npm run off-argentina -- [--salida ruta.json] [--informe ruta.md] [--cache carpeta] [--hasta N]
// Por defecto escribe en scripts/salida/ (ignorada por git): se revisa el informe antes de copiar el JSON a
// src/data/offArgentina.json.
//
// 1. Baja de la búsqueda de Open Food Facts (search-a-licious, la misma que usa la app) todas las páginas de
//    productos con país Argentina, de a 100, ordenados por código y esperando entre pedidos. La búsqueda trae
//    hasta 10000 resultados por consulta (y la API v2, sin cuenta, sólo 1000), así que se pide en tajadas que
//    tengan menos: por el prefijo del código de barras. Cada página queda en el caché: si se corta, se vuelve a
//    correr y retoma donde quedó. Si Open Food Facts no da abasto (429, 503, otro 5xx o una página HTML en vez
//    de JSON), reintenta con una espera cada vez más larga.
// 2. Se queda con los que tienen código de barras, nombre y kcal, proteínas, carbohidratos y grasas cada 100 g
//    o 100 ml (Open Food Facts ya pasa a 100 lo cargado cada 50 g, 200 ml o por porción), que pasan la revisión
//    sin categoría de src/lib/comida/plausibilidad.ts (macros que no suman más de 100 g, 4-4-9 ±15 % y no más
//    de 900 kcal) y que no parecen cargados por porción.
// 3. Saca los que ya están en los comunes (src/data/comunesArgentina.json): lo curado gana.
//
// Los valores son los de la ficha, sin corregir. Datos de Open Food Facts, bajo licencia ODbL: la base que sale
// es una base derivada y se distribuye bajo la misma licencia (ver src/data/LICENSE-DATOS.md).
//
// Cada producto es una fila (para que el archivo pese poco):
// [código, nombre, marca, kcal, proteínas, carbos, grasas, alcohol, porción, gramos de la porción, pistas]
// pistas: lo que la app usa para saber si se toma en ml (o 0 si no hay nada). La app arma la ficha con
// src/lib/comida/offArgentina.ts.
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { pareceCargadoPorPorcion, revisarGenerico } from '../src/lib/comida/plausibilidad.ts';

const USER_AGENT = 'UnaMas/0.1 (elias@fixcomap.com)';
const POR_PAGINA = 100;
// Cada tajada tiene que tener menos de MAXIMO_POR_CONSULTA productos (en 2026: 2849, 6186 y 8156).
const MAXIMO_POR_CONSULTA = 10000;
const TAJADAS = [
  { nombre: '7790', filtro: 'code:7790*' },
  { nombre: '779-resto', filtro: 'code:779* AND NOT code:7790*' },
  { nombre: 'otros', filtro: 'NOT code:779*' },
];
const ESPERA_MS = 6500;
// Si Open Food Facts no da abasto: 30 s, 1, 2, 4 y 8 minutos. Después, se corta (y se retoma desde el caché).
const REINTENTOS_MS = [30, 60, 120, 240, 480].map((s) => s * 1000);
const TIEMPO_MAXIMO_MS = 90 * 1000;
const CAMPOS = [
  'code',
  'product_name',
  'product_name_es',
  'brands',
  'nutriments',
  'nutrition_data_per',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'quantity',
  'product_quantity_unit',
  'categories_tags',
].join(',');
// De las categorías sólo se guardan las que dicen si es una bebida (o si es en polvo): las que mira la app.
// Las mismas que mira la app (src/lib/comida/openFoodFacts.ts) para saber si un producto va en ml.
const VOLUMEN = /^(ml|cl|dl|l|lt|lts|litros?)$/i;
const CANTIDAD_EN_VOLUMEN = /\d+(?:[.,]\d+)?\s*(ml|cl|dl|l|lt|lts|litros?)\b/i;
const CATEGORIA_UTIL = /beverage|soda|cola|water|juice|nectar|beer|milk|yogurt|drink|tea|powder|dried|dehydrated|instant|concentrate/;

const argumento = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : porDefecto;
};
const carpeta = new URL('salida/', import.meta.url);
mkdirSync(carpeta, { recursive: true });
const salida = argumento('salida', new URL('offArgentina.json', carpeta));
const informe = argumento('informe', new URL('off-argentina.informe.md', carpeta));
const cache = argumento('cache', new URL('cache-off-argentina/', carpeta));
mkdirSync(cache, { recursive: true });
const hasta = Number(argumento('hasta', Infinity));

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const url = (tajada, pagina) =>
  `https://search.openfoodfacts.org/search?q=${encodeURIComponent(`countries:"en:argentina" AND (${tajada.filtro})`)}` +
  `&sort_by=code&page_size=${POR_PAGINA}&page=${pagina}&fields=${CAMPOS}`;

class ErrorReintentable extends Error {}

async function pedir(tajada, pagina) {
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
  try {
    const respuesta = await fetch(url(tajada, pagina), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: control.signal,
    });
    const cuerpo = await respuesta.text();
    if (respuesta.status === 429 || respuesta.status >= 500 || cuerpo.trimStart().startsWith('<')) {
      throw new ErrorReintentable(`HTTP ${respuesta.status}`);
    }
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const json = JSON.parse(cuerpo);
    if (!Array.isArray(json.hits)) throw new ErrorReintentable('respuesta sin productos');
    return json;
  } catch (error) {
    // Sin conexión o sin respuesta a tiempo: también se reintenta.
    if (error instanceof ErrorReintentable || error.name === 'AbortError' || error.name === 'TypeError') {
      throw new ErrorReintentable(error.message);
    }
    throw error;
  } finally {
    clearTimeout(corte);
  }
}

let ultimoPedido = 0;
async function pagina(tajada, n) {
  const archivo = new URL(`${tajada.nombre}-${String(n).padStart(4, '0')}.json`, cache);
  if (existsSync(archivo)) return JSON.parse(readFileSync(archivo, 'utf8'));
  for (let intento = 0; ; intento++) {
    await esperar(Math.max(0, ultimoPedido + ESPERA_MS - Date.now()));
    ultimoPedido = Date.now();
    try {
      const json = await pedir(tajada, n);
      writeFileSync(archivo, JSON.stringify(json));
      return json;
    } catch (error) {
      if (!(error instanceof ErrorReintentable) || intento >= REINTENTOS_MS.length) {
        console.error(`\nNo se pudo bajar ${tajada.nombre} ${n} (${error.message}). Volvé a correrlo: retoma desde el caché.`);
        process.exit(1);
      }
      const espera = REINTENTOS_MS[intento];
      console.log(`  ${tajada.nombre} ${n}: ${error.message}, reintento en ${espera / 1000} s`);
      await esperar(espera);
    }
  }
}

// ── Bajar ──
const productos = [];
let paginas = 0;
for (const tajada of TAJADAS) {
  const primera = await pagina(tajada, 1);
  if (primera.count >= MAXIMO_POR_CONSULTA) {
    throw new Error(`la tajada ${tajada.nombre} tiene ${primera.count} productos: partila en más`);
  }
  const total = Math.min(Math.ceil(primera.count / POR_PAGINA), hasta);
  console.log(`${tajada.nombre}: ${primera.count} productos, ${total} páginas`);
  productos.push(...primera.hits);
  for (let n = 2; n <= total; n++) {
    process.stdout.write(`\r  [${n}/${total}]`);
    productos.push(...(await pagina(tajada, n)).hits);
  }
  paginas += total;
  console.log('');
}

// ── Filtrar ──
const texto = (x) => (typeof x === 'string' ? x.trim() : '');
const numero = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const redondear1 = (x) => Math.round(x * 10) / 10;
const comunes = new Set(
  JSON.parse(readFileSync(new URL('../src/data/comunesArgentina.json', import.meta.url), 'utf8'))
    .map((c) => c.codigo)
    .filter(Boolean),
);

const motivos = {};
const afuera = (motivo) => (motivos[motivo] = (motivos[motivo] ?? 0) + 1);
const vistos = new Set();
const filas = [];
for (const p of productos) {
  const codigo = texto(p.code);
  if (!/^\d{8,14}$/.test(codigo)) {
    afuera('código de barras inválido');
    continue;
  }
  if (vistos.has(codigo)) {
    afuera('repetido');
    continue;
  }
  vistos.add(codigo);
  if (comunes.has(codigo)) {
    afuera('ya está en los comunes');
    continue;
  }
  const nombre = texto(p.product_name_es) || texto(p.product_name);
  if (!nombre) {
    afuera('sin nombre');
    continue;
  }
  const n = p.nutriments ?? {};
  const valores = {
    kcal: numero(n['energy-kcal_100g']),
    proteinas: numero(n.proteins_100g),
    carbos: numero(n.carbohydrates_100g),
    grasas: numero(n.fat_100g),
    alcohol: numero(n.alcohol_100g) ?? undefined,
  };
  if ([valores.kcal, valores.proteinas, valores.carbos, valores.grasas].some((x) => x === null)) {
    afuera('le falta alguno de los cuatro valores');
    continue;
  }
  const revision = revisarGenerico(valores);
  if (!revision.ok) {
    afuera({ cierre: 'las kcal no cierran (4-4-9 ±15 %)', macros: 'macros de más de 100 g', rango: 'más de 900 kcal' }[revision.tipo] ?? revision.tipo);
    continue;
  }
  if (pareceCargadoPorPorcion(p)) {
    afuera('parece cargado por porción');
    continue;
  }
  const categorias = (Array.isArray(p.categories_tags) ? p.categories_tags : []).filter(
    (t) => typeof t === 'string' && CATEGORIA_UTIL.test(t),
  );
  // Sólo lo que puede decir que es líquido (en ml): la app decide con esLiquidoOff.
  const enVolumen = (x) => (VOLUMEN.test(texto(x)) ? texto(x) : '');
  const pistas = Object.fromEntries(
    [
      ['quantity', CANTIDAD_EN_VOLUMEN.test(texto(p.quantity)) ? texto(p.quantity) : ''],
      ['product_quantity_unit', enVolumen(p.product_quantity_unit)],
      ['serving_quantity_unit', enVolumen(p.serving_quantity_unit)],
      ['nutrition_data_per', /^100\s*ml$/i.test(texto(p.nutrition_data_per)) ? texto(p.nutrition_data_per) : ''],
      ['categories_tags', categorias.length ? categorias : ''],
    ].filter(([, v]) => v !== ''),
  );
  const porcionGramos = numero(Number(p.serving_quantity));
  filas.push([
    codigo,
    nombre,
    // La búsqueda da las marcas como etiquetas ("xx:la-serenisima"): sin el prefijo del idioma.
    texto(Array.isArray(p.brands) ? p.brands[0] : p.brands).split(',')[0].trim().replace(/^[a-z]{2}:/, ''),
    redondear1(valores.kcal),
    redondear1(valores.proteinas),
    redondear1(valores.carbos),
    redondear1(valores.grasas),
    valores.alcohol === undefined ? null : redondear1(valores.alcohol),
    texto(p.serving_size),
    porcionGramos && porcionGramos > 0 ? redondear1(porcionGramos) : null,
    Object.keys(pistas).length ? pistas : 0,
  ]);
}
filas.sort((a, b) => a[0].localeCompare(b[0]));

const json = `[\n${filas.map((f) => JSON.stringify(f)).join(',\n')}\n]\n`;
writeFileSync(salida, json);
const kb = Math.round(Buffer.byteLength(json) / 1024);
const resumen = Object.entries(motivos).sort((a, b) => b[1] - a[1]);
writeFileSync(
  informe,
  [
    `# Open Food Facts de Argentina: ${filas.length} productos (${kb} KB)`,
    '',
    `De ${productos.length} productos con país Argentina (${paginas} páginas de ${POR_PAGINA}, en ${TAJADAS.length} tajadas por código).`,
    '',
    '## Afuera',
    '',
    ...resumen.map(([motivo, cantidad]) => `- ${motivo}: ${cantidad}`),
    '',
  ].join('\n'),
);
console.log(`${filas.length} productos (${kb} KB), ${productos.length - filas.length} afuera:`);
for (const [motivo, cantidad] of resumen) console.log(`  ${motivo}: ${cantidad}`);
