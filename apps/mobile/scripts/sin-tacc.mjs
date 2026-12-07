// Arma la lista de productos "Sin TACC" (src/data/sinTacc.json): los de la base de Argentina
// (src/data/offArgentina.json) y los comunes (src/data/comunesArgentina.json) que Open Food Facts marca con una
// etiqueta de sin gluten, según src/lib/comida/reglaSinTacc.ts (nunca deducido de los ingredientes, y nada si la
// ficha se contradice).
// Uso: npm run sin-tacc -- [--salida ruta.json] [--informe ruta.md] [--cache carpeta]
// Por defecto escribe en scripts/salida/ (ignorada por git): se revisa el informe antes de copiar el JSON a
// src/data/sinTacc.json.
//
// Pide a la búsqueda de Open Food Facts (search-a-licious, la misma que usa la app) los productos con país
// Argentina, o con el código de alguno de los comunes, que tengan la etiqueta "No gluten" o "Sin TACC", de a 100 y
// esperando entre pedidos. Cada página queda en el caché: si se corta, se vuelve a correr y retoma.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { ETIQUETAS_SIN_TACC, motivoSinTacc } from '../src/lib/comida/reglaSinTacc.ts';

const USER_AGENT = 'UnaMas/0.1 (elias@fixcomap.com)';
const POR_PAGINA = 100;
const ESPERA_MS = 6500;
const REINTENTOS_MS = [30, 60, 120, 240, 480].map((s) => s * 1000);
const TIEMPO_MAXIMO_MS = 90 * 1000;
const CAMPOS = ['code', 'product_name', 'brands', 'labels', 'allergens', 'traces'].join(',');

const argumento = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : porDefecto;
};
const carpeta = new URL('salida/', import.meta.url);
mkdirSync(carpeta, { recursive: true });
const salida = argumento('salida', new URL('sinTacc.json', carpeta));
const informe = argumento('informe', new URL('sin-tacc.informe.md', carpeta));
const cache = argumento('cache', new URL('cache-sin-tacc/', carpeta));
mkdirSync(cache, { recursive: true });

const datos = new URL('../src/data/', import.meta.url);
const filasOff = JSON.parse(readFileSync(new URL('offArgentina.json', datos), 'utf8'));
const comunes = JSON.parse(readFileSync(new URL('comunesArgentina.json', datos), 'utf8'));
const enOff = new Map(filasOff.map((f) => [f[0], `${f[1]} (${f[2]})`]));
const enComunes = new Map(comunes.filter((c) => c.codigo).map((c) => [c.codigo, `${c.nombre} (${c.marca})`]));

const etiquetas = ETIQUETAS_SIN_TACC.map((e) => `labels:"${e}"`).join(' OR ');
const codigosComunes = [...enComunes.keys()].map((c) => `code:${c}`).join(' OR ');
const consulta = `(countries:"en:argentina" OR ${codigosComunes}) AND (${etiquetas})`;
const url = (pagina) =>
  `https://search.openfoodfacts.org/search?q=${encodeURIComponent(consulta)}` +
  `&sort_by=code&page_size=${POR_PAGINA}&page=${pagina}&fields=${CAMPOS}`;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
class ErrorReintentable extends Error {}

async function pedir(n) {
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
  try {
    const respuesta = await fetch(url(n), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: control.signal,
    });
    const cuerpo = await respuesta.text();
    if (respuesta.status === 429 || respuesta.status >= 500 || cuerpo.trimStart().startsWith('<')) {
      throw new ErrorReintentable(`HTTP ${respuesta.status}`);
    }
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}: ${cuerpo.slice(0, 300)}`);
    const json = JSON.parse(cuerpo);
    if (!Array.isArray(json.hits)) throw new ErrorReintentable('respuesta sin productos');
    return json;
  } catch (error) {
    if (error instanceof ErrorReintentable || error.name === 'AbortError' || error.name === 'TypeError') {
      throw new ErrorReintentable(error.message);
    }
    throw error;
  } finally {
    clearTimeout(corte);
  }
}

let ultimoPedido = 0;
async function pagina(n) {
  const archivo = new URL(`pagina-${String(n).padStart(4, '0')}.json`, cache);
  if (existsSync(archivo)) return JSON.parse(readFileSync(archivo, 'utf8'));
  for (let intento = 0; ; intento++) {
    await esperar(Math.max(0, ultimoPedido + ESPERA_MS - Date.now()));
    ultimoPedido = Date.now();
    try {
      const json = await pedir(n);
      writeFileSync(archivo, JSON.stringify(json));
      return json;
    } catch (error) {
      if (!(error instanceof ErrorReintentable) || intento >= REINTENTOS_MS.length) {
        console.error(`\nNo se pudo bajar la página ${n} (${error.message}). Volvé a correrlo: retoma desde el caché.`);
        process.exit(1);
      }
      const espera = REINTENTOS_MS[intento];
      console.log(`  página ${n}: ${error.message}, reintento en ${espera / 1000} s`);
      await esperar(espera);
    }
  }
}

// ── Bajar ──
const fichas = [];
const primera = await pagina(1);
for (let n = 1; n <= primera.page_count; n++) {
  const json = n === 1 ? primera : await pagina(n);
  fichas.push(...json.hits);
  process.stdout.write(`\rpágina ${n}/${primera.page_count}`);
}
console.log(`\n${fichas.length} fichas con etiqueta de sin gluten (de ${primera.count})`);

// ── Elegir ──
const marcados = new Set();
const descartados = [];
for (const f of fichas) {
  if (typeof f.code !== 'string') continue;
  const motivo = motivoSinTacc(f);
  if (motivo === 'marcado') marcados.add(f.code);
  else descartados.push({ codigo: f.code, nombre: f.product_name ?? '', motivo });
}
// Si el mismo código vino dos veces y una se contradice, no se marca.
for (const d of descartados) marcados.delete(d.codigo);

const codigos = [...marcados].filter((c) => enOff.has(c) || enComunes.has(c)).sort();
const deComunes = codigos.filter((c) => enComunes.has(c));
const fecha = new Date().toISOString().slice(0, 10);
writeFileSync(salida, `${JSON.stringify({ fecha, etiquetas: ETIQUETAS_SIN_TACC, codigos })}\n`);

const lineas = [
  `# Sin TACC (${fecha})`,
  '',
  `- Fichas de Open Food Facts con etiqueta de sin gluten: ${fichas.length}`,
  `- Marcadas (sin contradicciones): ${marcados.size}`,
  `- Descartadas porque la ficha se contradice: ${descartados.length}`,
  `- En la app (están en la base de Argentina o en los comunes): **${codigos.length}**, de ellas ${deComunes.length} comunes`,
  '',
  '## Comunes marcados',
  '',
  ...deComunes.map((c) => `- ${c} ${enComunes.get(c)}`),
  '',
  '## Descartados por contradecirse',
  '',
  ...descartados.map((d) => `- ${d.codigo} ${d.nombre} (${d.motivo})`),
  '',
];
writeFileSync(informe, lineas.join('\n'));
console.log(`${codigos.length} productos de la app marcados Sin TACC (${deComunes.length} comunes). Informe: ${informe}`);
