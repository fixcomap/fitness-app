// Arma los "comunes de Argentina": productos de marca de consumo diario, con los datos de Open Food Facts.
// Uso: npm run comunes-argentina -- [--salida ruta.json] [--informe ruta.md] [--solo categoria] [--cache carpeta]
// Por defecto escribe en scripts/salida/ (ignorada por git): se revisa el informe antes de copiar el JSON a
// src/data/comunesArgentina.json. Las respuestas quedan en el caché: si se corta, se retoma sin repetir pedidos.
//
// Por cada producto de comunes-argentina.lista.json:
// 1. busca en Open Food Facts los de Argentina cuyo nombre o marca tenga lo pedido (`debe`, con alternativas
//    separadas por |) y nada de lo excluido (`no`);
// 2. pide la ficha de los más escaneados y se queda con la más completa que pasa la revisión de
//    src/lib/comida/plausibilidad.ts (tiene kcal y macros, las kcal cierran y están en el rango de su
//    categoría);
// 3. escribe los elegidos (JSON) y un informe con la tabla y los que quedaron afuera, y por qué.
//
// Los valores son los de la ficha, sin corregir. Datos de Open Food Facts, bajo licencia ODbL.
//
// Verificados a mano (comunes-argentina.verificados.json): valores leídos de la etiqueta, que ganan siempre
// sobre lo que traiga Open Food Facts. Cada uno nombra en `producto` un producto de la lista; puede cambiarle
// el nombre y fijar el código y la porción. Si Open Food Facts no trae ninguna ficha buena, entra igual, aunque
// no tenga código de barras (en la app se busca por nombre).
// Para sumar uno: copiar el de la Coca-Cola, con los valores cada 100 g o 100 ml y lo que dice la etiqueta.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { esCategoriaComun, revisarValores } from '../src/lib/comida/plausibilidad.ts';
import { aplicarVerificado, entraEnLaTabla } from '../src/lib/comida/verificadoComun.ts';

const USER_AGENT = 'UnaMas/0.1 (elias@fixcomap.com)';
// La búsqueda admite pocos pedidos por minuto; las fichas, más.
const ESPERA_BUSQUEDA_MS = 6500;
const ESPERA_FICHA_MS = 700;
const FICHAS_POR_PRODUCTO = 6;
const CAMPOS_FICHA = [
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
  'product_quantity',
  'product_quantity_unit',
  'countries_tags',
  'completeness',
  'unique_scans_n',
].join(',');
// Bebidas y lácteos que se toman: se cargan en ml.
const CATEGORIAS_LIQUIDAS = new Set(['gaseosa', 'gaseosa-zero', 'agua-saborizada', 'jugo', 'cerveza', 'leche', 'chocolatada']);
// En las bebidas, Open Food Facts (y la etiqueta) dan los valores cada 100 ml: con densidad 1, 100 ml cuentan como
// esos 100 (como hace la app con los envasados en ml). Con la densidad real se contarían de más.
// Salvo los que fijan su densidad en la lista: los yogures bebibles dan los valores cada 100 g (1,05 g/ml), y
// en la app se cargan en ml como la leche. La porción de un verificado va en gramos (un vaso de 200 ml: 210 g).
const DENSIDAD_LIQUIDOS = 1;

const argumento = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : porDefecto;
};
const carpeta = new URL('./salida/', import.meta.url);
const salida = argumento('salida', new URL('comunesArgentina.json', carpeta));
const informe = argumento('informe', new URL('comunes-argentina.informe.md', carpeta));
const cache = argumento('cache', new URL('cache/', carpeta));
mkdirSync(cache, { recursive: true });
const solo = argumento('solo', null);

const lista = JSON.parse(readFileSync(new URL('./comunes-argentina.lista.json', import.meta.url), 'utf8'));
for (const p of lista) if (!esCategoriaComun(p.categoria)) throw new Error(`categoría desconocida: ${p.categoria}`);
const verificados = new Map(
  JSON.parse(readFileSync(new URL('./comunes-argentina.verificados.json', import.meta.url), 'utf8')).map((v) => [
    v.producto,
    v,
  ]),
);
for (const nombre of verificados.keys()) {
  if (!lista.some((p) => p.nombre === nombre)) throw new Error(`verificado de un producto que no está en la lista: ${nombre}`);
}
// Los verificados también se revisan, pero sólo para avisar: ganan igual.
const avisosVerificados = [];

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const normalizar = (t) =>
  ` ${String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()} `;
// Palabra o frase entera, con plural: "lay" está en "lay s" (Lay's) y "galletita" en "galletitas", pero
// "powerade" no está en "poweraded".
const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tiene = (texto, palabra) => new RegExp(` ${escapar(normalizar(palabra).trim())}(s|es)? `).test(texto);

// Una ficha es del producto buscado si:
// - su marca (brands) es la de la lista o una de las palabras obligatorias (la línea: Sprite, Levité, Okebon);
// - su nombre tiene las palabras obligatorias (`debe`, con alternativas separadas por |). Las que son la
//   marca pueden estar sólo en la marca ("Jamón cocido" de Paladini), salvo que sean todo lo que se pide:
//   entonces tienen que estar en el nombre (Lay's → "Jamón Serrano" no es una Lay's clásica);
// - ni el nombre ni la marca tienen nada de lo excluido (`no`).
const palabrasDe = (t) => normalizar(t).trim().split(' ');
function coincide(p, nombreOff, marcasOff) {
  const nombre = normalizar(nombreOff);
  const marcas = normalizar(marcasOff);
  if (!marcas.trim()) return false;
  const alternativas = (grupo) => grupo.split('|');
  const deLaMarca = new Set(palabrasDe(p.marca));
  const esMarca = (grupo) => alternativas(grupo).every((a) => palabrasDe(a).every((w) => deLaMarca.has(w)));
  const marcaOk = tiene(marcas, p.marca) || p.debe.some((g) => alternativas(g).some((a) => tiene(marcas, a)));
  const soloMarca = p.debe.every(esMarca);
  const nombreOk = p.debe.every(
    (g) => (!soloMarca && esMarca(g) && tiene(marcas, g)) || alternativas(g).some((a) => tiene(nombre, a)),
  );
  const excluido = (p.no ?? []).some((w) => tiene(nombre, w) || tiene(marcas, w));
  return marcaOk && nombreOk && !excluido;
}
const nombreDe = (f) => `${f.product_name ?? ''} ${f.product_name_es ?? ''}`;

// Devuelve también si vino del caché (entonces no hace falta esperar entre pedidos).
async function pedir(url, intentos = 4) {
  const archivo = new URL(`${createHash('sha1').update(url).digest('hex')}.json`, cache);
  if (existsSync(archivo)) return { json: JSON.parse(readFileSync(archivo, 'utf8')), guardado: true };
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (r.ok) {
      const json = await r.json();
      writeFileSync(archivo, JSON.stringify(json));
      return { json, guardado: false };
    }
    if (i >= intentos || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`${r.status} en ${url}`);
    await esperar(30000 * i);
  }
}

// La búsqueda exige todas las palabras en el nombre ("coca cola zero" no encuentra "Coca zero"): se busca
// también por las palabras obligatorias y por la marca, como hace la app.
const etiquetaMarca = (t) => normalizar(t).trim().replace(/ /g, '-');
function consulta(p) {
  const limpiar = (t) => t.replace(/["\():*?~^[\]{}!+\-/<>=&|']/g, ' ').replace(/\s+/g, ' ').trim();
  const partes = new Set([`(${limpiar(p.buscar)})`, `(${limpiar(p.debe.map((g) => g.split('|')[0]).join(' '))})`]);
  partes.add(`brands:"${etiquetaMarca(p.marca)}"`);
  return `(${[...partes].join(' OR ')}) AND countries:"en:argentina"`;
}
const buscar = (p) =>
  pedir(
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(consulta(p))}` +
      '&page_size=100&fields=code,product_name,product_name_es,brands,unique_scans_n,popularity_key',
  );
async function ficha(codigo) {
  const { json, guardado } = await pedir(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=${CAMPOS_FICHA}`);
  if (!guardado) await esperar(ESPERA_FICHA_MS);
  return json.product;
}

const numero = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
function valores(n = {}) {
  const kcal = numero(n['energy-kcal_100g']) ?? (numero(n['energy-kj_100g']) ?? NaN) / 4.184;
  return {
    kcal,
    proteinas: numero(n.proteins_100g) ?? NaN,
    carbos: numero(n.carbohydrates_100g) ?? NaN,
    grasas: numero(n.fat_100g) ?? NaN,
    alcohol: numero(n.alcohol_100g),
    fibra: numero(n.fiber_100g),
    polioles: numero(n.polyols_100g),
  };
}
const textoMarcas = (b) => (Array.isArray(b) ? b.join(' ') : String(b ?? '')).replace(/\bxx:/g, '');
const redondear1 = (x) => Math.round(x * 10) / 10;

const GRUPOS_AFUERA = {
  'sin-resultados': 'Afuera: no está en Open Food Facts (ninguna ficha de Argentina de esa marca y nombre)',
  'sin-valores': 'Afuera: está, pero sus fichas no tienen kcal y macros',
  'no-cierran': 'Afuera: las kcal no cierran con los macros (u otros problemas de la ficha)',
};

const elegidos = [];
const afuera = [];
const productos = solo ? lista.filter((p) => p.categoria === solo) : lista;
for (const [i, p] of productos.entries()) {
  process.stdout.write(`[${i + 1}/${productos.length}] ${p.nombre}… `);
  const motivos = [];
  // Fichas que cierran y sólo fallan por el rango de la categoría: se listan aparte para revisarlas.
  const porRango = [];
  let mejor = null;
  const tipos = [];
  try {
    // Con código en la lista, primero esa ficha: si es del producto y pasa la revisión, no se busca.
    if (p.codigo) {
      const f = await ficha(p.codigo);
      const nombre = f ? f.product_name_es || f.product_name || '(sin nombre)' : '(no existe)';
      const revision = f ? revisarValores(valores(f.nutriments), p.categoria) : { ok: false, tipo: 'faltan', motivo: 'no existe' };
      if (f && !coincide(p, nombreDe(f), textoMarcas(f.brands))) motivos.push(`${p.codigo} ${nombre}: no coincide con el producto`);
      else if (!revision.ok) {
        motivos.push(`${p.codigo} ${nombre}: ${revision.motivo}`);
        tipos.push(revision.tipo);
      } else mejor = { f, v: valores(f.nutriments), revision, nombre, puntaje: [Infinity, 0] };
    }
    const { json, guardado } = mejor ? { json: {}, guardado: true } : await buscar(p);
    const hits = json.hits ?? [];
    if (!guardado) await esperar(ESPERA_BUSQUEDA_MS);
    const candidatos = hits
      .filter((h) => h.code !== p.codigo && coincide(p, nombreDe(h), textoMarcas(h.brands)))
      .sort((a, b) => (b.unique_scans_n ?? 0) - (a.unique_scans_n ?? 0) || (b.popularity_key ?? 0) - (a.popularity_key ?? 0))
      .slice(0, FICHAS_POR_PRODUCTO);
    if (candidatos.length === 0 && !mejor) {
      motivos.push(`ningún resultado de Argentina de ${p.marca} con ${p.debe.join(' + ')} en el nombre`);
    }
    for (const c of candidatos) {
      const f = await ficha(c.code);
      if (!f) continue;
      const nombre = f.product_name_es || f.product_name || '(sin nombre)';
      if (!(f.countries_tags ?? []).includes('en:argentina')) {
        motivos.push(`${c.code} ${nombre}: no es de Argentina`);
        tipos.push('pais');
        continue;
      }
      const v = valores(f.nutriments);
      const revision = revisarValores(v, p.categoria);
      if (!revision.ok) {
        motivos.push(`${c.code} ${nombre}: ${revision.motivo}`);
        tipos.push(revision.tipo);
        if (revision.tipo === 'rango') porRango.push({ codigo: c.code, nombre, v, motivo: revision.motivo });
        continue;
      }
      const puntaje = [f.completeness ?? 0, f.unique_scans_n ?? 0];
      if (!mejor || puntaje[0] > mejor.puntaje[0] || (puntaje[0] === mejor.puntaje[0] && puntaje[1] > mejor.puntaje[1])) {
        mejor = { f, v, revision, nombre, puntaje };
      }
    }
  } catch (error) {
    motivos.push(`error al consultar: ${error.message}`);
  }
  const verificado = verificados.get(p.nombre);
  if (verificado) {
    const revision = revisarValores(verificado, p.categoria);
    if (!revision.ok) avisosVerificados.push(`${p.nombre}: ${revision.motivo}`);
  }
  mejor = aplicarVerificado(mejor, verificado);
  if (!entraEnLaTabla(mejor)) {
    console.log('afuera');
    // El motivo del producto: el rango (a revisar), sin resultados, fichas sin valores u otros.
    const grupo = porRango.length
      ? 'rango'
      : tipos.length === 0
        ? 'sin-resultados'
        : tipos.every((t) => t === 'faltan')
          ? 'sin-valores'
          : 'no-cierran';
    afuera.push({ p, motivos, porRango, grupo });
    continue;
  }
  console.log(`${mejor.f.code ?? 'sin código'} (${redondear1(mejor.v.kcal)} kcal)`);
  const { f, v, revision } = mejor;
  const liquido = CATEGORIAS_LIQUIDAS.has(p.categoria) || p.liquido === true;
  const { verificado: aMano } = mejor;
  elegidos.push({
    codigo: f.code ?? null,
    nombre: aMano?.nombre ?? p.nombre,
    marca: p.marca,
    categoria: p.categoria,
    sinonimos: p.sinonimos ?? [],
    kcal: Math.round(v.kcal),
    proteinas: redondear1(v.proteinas),
    carbos: redondear1(v.carbos),
    grasas: redondear1(v.grasas),
    ...(liquido ? { liquido: true, densidad: p.densidad ?? DENSIDAD_LIQUIDOS } : {}),
    porcion:
      aMano?.porcion ?? (f.serving_size ? { texto: f.serving_size, cantidad: numero(f.serving_quantity) ?? null } : null),
    ...(aMano ? { verificado: { fecha: aMano.verificado, etiqueta: aMano.etiqueta } } : {}),
    ...(revision.alcoholInferido !== undefined ? { alcoholInferido: revision.alcoholInferido } : {}),
    nombreOff: mejor.nombre,
    completitud: redondear1((f.completeness ?? 0) * 100) / 100,
  });
}

// Un mismo código elegido para dos productos: es un error de la lista.
const porCodigo = new Map();
for (const e of elegidos) if (e.codigo) porCodigo.set(e.codigo, [...(porCodigo.get(e.codigo) ?? []), e.nombre]);
const repetidos = [...porCodigo].filter(([, nombres]) => nombres.length > 1);

writeFileSync(salida, `${JSON.stringify(elegidos, null, 2)}\n`);
const fila = (e) =>
  `| ${e.verificado ? '✔ ' : ''}${e.nombre} | ${e.marca} | ${e.categoria} | ${e.kcal}${e.liquido ? ' /100 ml' : ''} | ${e.proteinas} | ${e.carbos} | ${e.grasas} | ${e.codigo ?? '—'} | ${e.nombreOff}${e.alcoholInferido ? ` (alcohol inferido ${e.alcoholInferido} %)` : ''} |`;
writeFileSync(
  informe,
  [
    `# Comunes de Argentina: ${elegidos.length} elegidos, ${afuera.length} afuera`,
    '',
    '✔ = verificado a mano con la etiqueta (gana sobre Open Food Facts).',
    '',
    ...(avisosVerificados.length
      ? ['**Verificados que no pasan la revisión (entran igual):**', ...avisosVerificados.map((a) => `- ${a}`), '']
      : []),
    '| Producto | Marca | Categoría | kcal | P | C | G | Código | Nombre en Open Food Facts |',
    '|---|---|---|---|---|---|---|---|---|',
    ...elegidos.map(fila),
    '',
    '## Afuera sólo por el rango de su categoría (las kcal cierran: a revisar)',
    '',
    '| Producto | Categoría | kcal | P | C | G | Código | Nombre en Open Food Facts | Motivo |',
    '|---|---|---|---|---|---|---|---|---|',
    ...afuera.flatMap(({ p, porRango: fichas }) =>
      fichas.map(
        (f) =>
          `| ${p.nombre} | ${p.categoria} | ${Math.round(f.v.kcal)} | ${redondear1(f.v.proteinas)} | ${redondear1(f.v.carbos)} | ${redondear1(f.v.grasas)} | ${f.codigo} | ${f.nombre} | ${f.motivo} |`,
      ),
    ),
    '',
    ...Object.entries(GRUPOS_AFUERA).flatMap(([grupo, titulo]) => {
      const estos = afuera.filter((a) => a.grupo === grupo);
      if (estos.length === 0) return [];
      return [
        '',
        `## ${titulo} (${estos.length})`,
        '',
        ...estos.flatMap(({ p, motivos }) => [`- **${p.nombre}** (${p.marca}, ${p.categoria})`, ...motivos.map((m) => `  - ${m}`)]),
      ];
    }),
    ...(repetidos.length ? ['', '## Códigos repetidos', '', ...repetidos.map(([c, n]) => `- ${c}: ${n.join(', ')}`)] : []),
    '',
  ].join('\n'),
);
console.log(`\n${elegidos.length} elegidos, ${afuera.length} afuera, ${repetidos.length} códigos repetidos.`);
