// Cuánto se come de un alimento (en unidades o en gramos) y sus kcal y macros.
import {
  esPlato,
  gramosPlato,
  MAXIMO_GRAMOS_PLATO,
  minimoGramosPlato,
  normalizar,
  type Alimento,
  type Nutrientes,
  type Porcion,
} from './alimentos';

export type Cantidad =
  | { modo: 'unidades'; unidades: number; porcion: number } // porcion: índice en porcionesDe(alimento)
  | { modo: 'gramos'; gramos: number }
  // Sólo en los líquidos. Se guarda en ml; litros: se ve y se escribe en L (1500 ml → "1,5 L").
  | { modo: 'ml'; ml: number; litros: boolean };

// Cómo se carga en el control: unidades, gramos, ml o L (los dos últimos son el modo 'ml').
export type Medida = 'unidades' | 'gramos' | 'ml' | 'L';

export const LIMITES_CANTIDAD = {
  unidades: { min: 0.5, max: 20, paso: 0.5 },
  // desde 1 g: 5 ml de aceite son 4,6 g. El + y − van de a 5 hasta 100 g y de a 10 desde ahí (ver cambiarCantidad).
  gramos: { min: 1, max: 2000, pasoFino: 5, hastaPasoFino: 100, paso: 10 },
  // En ml, el mismo paso que en gramos; en L, de a 0,25 L. Hasta 3 L (una botella de gaseosa de 2,25 L).
  ml: { min: 1, max: 3000, pasoFino: 5, hastaPasoFino: 100, paso: 10, pasoLitros: 250 },
} as const;

// Lo que se propone para un líquido sin porción: un vaso.
const ML_INICIAL = 200;

const redondear = (x: number, paso: number) => Math.round(x / paso) * paso;
const acotar = (x: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, x));
// El siguiente múltiplo de paso hacia arriba o hacia abajo: 155 g + → 160 g, − → 150 g.
const siguiente = (x: number, paso: number, sentido: 1 | -1) =>
  sentido > 0 ? (Math.floor(x / paso + 1e-9) + 1) * paso : (Math.ceil(x / paso - 1e-9) - 1) * paso;

// Lo que se propone al elegir un alimento: 1 unidad si tiene porciones, si no 100 g. Un plato, entero. Un
// líquido, en ml: lo de su primera porción (la taza de leche, 240 ml), o un vaso (200 ml).
export function cantidadInicial(alimento: Alimento): Cantidad {
  if (esPlato(alimento)) return { modo: 'gramos', gramos: gramosPlato(alimento.ingredientes) };
  if (alimento.liquido) {
    const porcion = alimento.porciones[0];
    const ml = porcion ? redondearMl(porcion.gramos / densidadDe(alimento)) : ML_INICIAL;
    return { modo: 'ml', ml, litros: false };
  }
  return alimento.porciones.length > 0
    ? { modo: 'unidades', unidades: 1, porcion: 0 }
    : { modo: 'gramos', gramos: 100 };
}

// Gramos por ml: la del alimento, o 1 (como el agua) si no se conoce.
export const densidadDe = (alimento: Alimento) => alimento.densidad ?? 1;

// ── Porciones genéricas: cucharadita, cucharada, taza y vaso ──

export const PORCIONES_GENERICAS = [
  { nombre: 'cucharadita', plural: 'cucharaditas', ml: 5 },
  { nombre: 'cucharada', plural: 'cucharadas', ml: 15 },
  { nombre: 'taza', plural: 'tazas', ml: 240 },
  { nombre: 'vaso', plural: 'vasos', ml: 200 },
] as const;

// Las llevan los alimentos con densidad (los líquidos siempre tienen) y los que no tienen porción propia
// (un envasado sin porción, uno creado a mano). A una milanesa o una banana no les sirven; a un plato, tampoco.
export function llevaGenericas(alimento: Alimento): boolean {
  if (esPlato(alimento) || alimento.origen === 'plato') return false;
  return alimento.densidad !== undefined || alimento.porciones.length === 0;
}

// Las porciones del alimento: las suyas y, después, las genéricas que no tenga ya con ese nombre (la taza
// de leche de 250 g gana a la de 240 ml). En gramos con su densidad; sin densidad conocida, con 1 g/ml y
// estimadas. Siempre en el mismo orden: el índice de una cantidad apunta acá.
export function porcionesDe(alimento: Alimento): Porcion[] {
  if (!llevaGenericas(alimento)) return alimento.porciones;
  const propias = new Set(alimento.porciones.map((p) => normalizar(p.nombre)));
  const genericas = PORCIONES_GENERICAS.filter((g) => !propias.has(g.nombre)).map((g) => ({
    nombre: g.nombre,
    plural: g.plural,
    gramos: Math.round(g.ml * densidadDe(alimento) * 10) / 10,
    estimada: alimento.densidad === undefined,
  }));
  return genericas.length > 0 ? [...alimento.porciones, ...genericas] : alimento.porciones;
}

export const porcionDe = (alimento: Alimento, indice: number): Porcion | undefined => porcionesDe(alimento)[indice];

// Para guardar en el diario: si la cantidad usa una porción genérica, el alimento se guarda con todas sus
// porciones, así lo guardado no depende de cómo se calculen las genéricas más adelante.
export function conPorcionesDeCantidad(alimento: Alimento, cantidad: Cantidad): Alimento {
  if (cantidad.modo !== 'unidades' || cantidad.porcion < alimento.porciones.length) return alimento;
  const porciones = porcionesDe(alimento);
  return porciones[cantidad.porcion] ? { ...alimento, porciones } : alimento;
}

// Al múltiplo del paso del −/+ (de 5 hasta 100 ml, de 10 arriba), dentro de los límites.
function redondearMl(ml: number): number {
  const l = LIMITES_CANTIDAD.ml;
  return acotar(redondear(ml, ml <= l.hastaPasoFino ? l.pasoFino : l.paso), l);
}

export function gramosDe(alimento: Alimento, cantidad: Cantidad): number {
  if (cantidad.modo === 'gramos') return cantidad.gramos;
  if (cantidad.modo === 'ml') return Math.round(cantidad.ml * densidadDe(alimento) * 10) / 10;
  const porcion = porcionDe(alimento, cantidad.porcion);
  return porcion ? cantidad.unidades * porcion.gramos : 0;
}

// kcal enteras y macros con un decimal, para los gramos indicados.
export function nutrientesDe(alimento: Alimento, gramos: number): Nutrientes {
  const f = Math.max(0, gramos) / 100;
  return {
    kcal: Math.round(alimento.kcal * f),
    proteinas: Math.round(alimento.proteinas * f * 10) / 10,
    carbos: Math.round(alimento.carbos * f * 10) / 10,
    grasas: Math.round(alimento.grasas * f * 10) / 10,
  };
}

export function nutrientesCantidad(alimento: Alimento, cantidad: Cantidad): Nutrientes {
  return nutrientesDe(alimento, gramosDe(alimento, cantidad));
}

export function sumarNutrientes(lista: readonly Nutrientes[]): Nutrientes {
  const total = lista.reduce(
    (t, n) => ({
      kcal: t.kcal + n.kcal,
      proteinas: t.proteinas + n.proteinas,
      carbos: t.carbos + n.carbos,
      grasas: t.grasas + n.grasas,
    }),
    { kcal: 0, proteinas: 0, carbos: 0, grasas: 0 },
  );
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    kcal: Math.round(total.kcal),
    proteinas: r1(total.proteinas),
    carbos: r1(total.carbos),
    grasas: r1(total.grasas),
  };
}

// El botón − o +: de a media unidad; en gramos, al múltiplo de 5 siguiente o anterior hasta 100 g y de 10
// desde ahí (1 → 5 → 10 … 95 → 100 → 110; 23 → 25 o 20). Debajo de 5 g, el − va al mínimo (1 g).
export function cambiarCantidad(cantidad: Cantidad, sentido: 1 | -1): Cantidad {
  if (cantidad.modo === 'unidades') {
    const l = LIMITES_CANTIDAD.unidades;
    return { ...cantidad, unidades: acotar(siguiente(cantidad.unidades, l.paso, sentido), l) };
  }
  if (cantidad.modo === 'ml') {
    // En L, de a 0,25 L; con − no baja de 0,25 L (y si ya está debajo, como 0,24 L, se queda); en ml, como
    // los gramos.
    const l = LIMITES_CANTIDAD.ml;
    if (cantidad.litros) {
      const nuevo = siguiente(cantidad.ml, l.pasoLitros, sentido);
      const ml = nuevo < l.pasoLitros ? Math.min(cantidad.ml, l.pasoLitros) : Math.min(nuevo, l.max);
      return { ...cantidad, ml };
    }
    const fino = sentido > 0 ? cantidad.ml < l.hastaPasoFino : cantidad.ml <= l.hastaPasoFino;
    const nuevo = siguiente(cantidad.ml, fino ? l.pasoFino : l.paso, sentido);
    return { ...cantidad, ml: acotar(nuevo < l.pasoFino ? l.min : nuevo, l) };
  }
  const l = LIMITES_CANTIDAD.gramos;
  const g = cantidad.gramos;
  const fino = sentido > 0 ? g < l.hastaPasoFino : g <= l.hastaPasoFino;
  const nuevo = siguiente(g, fino ? l.pasoFino : l.paso, sentido);
  return { modo: 'gramos', gramos: acotar(nuevo < l.pasoFino ? l.min : nuevo, l) };
}

// El − y + del plato entero: siempre de a 5 g sobre el total (200 → 195 → 190; 192,5 → 190 o 195), entre
// 1 g por ingrediente y lo que puede pesar un plato. El resto de los alimentos, como cambiarCantidad.
export const PASO_PLATO = 5;
export function pasoCantidad(alimento: Alimento, cantidad: Cantidad, sentido: 1 | -1): Cantidad {
  if (!esPlato(alimento) || cantidad.modo !== 'gramos') return cambiarCantidad(cantidad, sentido);
  const minimo = minimoGramosPlato(alimento);
  const gramos = acotar(siguiente(cantidad.gramos, PASO_PLATO, sentido), { min: minimo, max: MAXIMO_GRAMOS_PLATO });
  return { modo: 'gramos', gramos };
}

// Elegir otra porción del alimento (de cucharadita a cucharada, de taza a vaso): se mantiene cuántas
// (1 cucharadita → 1 cucharada). Desde gramos, 1 de esa porción. Si no existe, no cambia.
export function cambiarPorcion(alimento: Alimento, cantidad: Cantidad, porcion: number): Cantidad {
  if (!porcionDe(alimento, porcion)) return cantidad;
  const unidades = cantidad.modo === 'unidades' ? cantidad.unidades : 1;
  return { modo: 'unidades', unidades, porcion };
}

// Las medidas del control para este alimento: unidades si tiene porciones, gramos siempre, ml y L si es
// líquido.
export function medidasDe(alimento: Alimento): Medida[] {
  return [
    ...(porcionesDe(alimento).length > 0 ? (['unidades'] as const) : []),
    'gramos',
    ...(alimento.liquido ? (['ml', 'L'] as const) : []),
  ];
}

export function medidaDe(cantidad: Cantidad): Medida {
  if (cantidad.modo === 'ml') return cantidad.litros ? 'L' : 'ml';
  return cantidad.modo;
}

// Pasar a otra medida manteniendo más o menos lo mismo. De ml a L (y al revés) es lo mismo, sólo se ve
// distinto. Si el alimento no tiene esa medida, no cambia.
export function cambiarMedida(alimento: Alimento, cantidad: Cantidad, medida: Medida): Cantidad {
  if (medida === medidaDe(cantidad) || !medidasDe(alimento).includes(medida)) return cantidad;
  if (medida === 'ml' || medida === 'L') {
    const litros = medida === 'L';
    if (cantidad.modo === 'ml') return { ...cantidad, litros };
    return { modo: 'ml', ml: redondearMl(gramosDe(alimento, cantidad) / densidadDe(alimento)), litros };
  }
  return cambiarModo(alimento, cantidad, medida);
}

// Pasar de unidades a gramos (o al revés) manteniendo más o menos lo mismo.
export function cambiarModo(alimento: Alimento, cantidad: Cantidad, modo: 'unidades' | 'gramos'): Cantidad {
  if (cantidad.modo === modo) return cantidad;
  if (modo === 'gramos') {
    return { modo: 'gramos', gramos: acotar(redondear(gramosDe(alimento, cantidad), 5), LIMITES_CANTIDAD.gramos) };
  }
  const indice = porcionParaGramos(alimento, gramosDe(alimento, cantidad));
  const porcion = porcionDe(alimento, indice);
  if (!porcion) return cantidad; // sin porciones, sólo gramos
  const unidades = acotar(redondear(gramosDe(alimento, cantidad) / porcion.gramos, 0.5), LIMITES_CANTIDAD.unidades);
  return { modo: 'unidades', unidades, porcion: indice };
}

// De gramos a unidades: la primera porción propia; si sólo tiene genéricas, la que más se acerca a 1 (100 g
// de granola → ½ vaso, no 20 cucharaditas).
function porcionParaGramos(alimento: Alimento, gramos: number): number {
  if (alimento.porciones.length > 0) return 0;
  const distancia = (p: Porcion) => Math.abs(Math.log(Math.max(gramos, 1) / p.gramos));
  return porcionesDe(alimento).reduce((mejor, p, i, todas) => (distancia(p) < distancia(todas[mejor]) ? i : mejor), 0);
}

// Los gramos escritos a mano: entero entre 1 y 2.000, o null.
export function leerGramos(texto: string): number | null {
  const limpio = texto.trim().replace(/\./g, '');
  if (!/^\d+$/.test(limpio)) return null;
  const g = Number(limpio);
  return g >= LIMITES_CANTIDAD.gramos.min && g <= LIMITES_CANTIDAD.gramos.max ? g : null;
}

// 1.5 → "1,5"; 2 → "2".
export function formatearDecimal(x: number): string {
  return String(Math.round(x * 10) / 10).replace('.', ',');
}

// Lo que muestra el campo de gramos: "30", "4,6" (5 ml de aceite). Con String(4.6) sería "4.6", y
// leerGramos lo leería como 46 (el punto es de miles).
export const textoGramos = (gramos: number) => formatearDecimal(gramos);

// Al salir del campo: los gramos nuevos, o null si no se escribió nada distinto (o no es válido).
export function gramosEscritos(texto: string, actuales: number): number | null {
  return texto.trim() === textoGramos(actuales) ? null : leerGramos(texto);
}

// Los ml escritos a mano: entero entre 1 y 3.000, o null.
export function leerMl(texto: string): number | null {
  const limpio = texto.trim().replace(/\./g, '');
  if (!/^\d+$/.test(limpio)) return null;
  const ml = Number(limpio);
  return ml >= LIMITES_CANTIDAD.ml.min && ml <= LIMITES_CANTIDAD.ml.max ? ml : null;
}

// Los litros escritos a mano ("1,5", "0.75", "2"), en ml: hasta 3 L, o null.
export function leerLitros(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(limpio)) return null;
  const ml = Math.round(Number(limpio) * 1000);
  return ml >= LIMITES_CANTIDAD.ml.min && ml <= LIMITES_CANTIDAD.ml.max ? ml : null;
}

// Lo que muestra el campo en L: 1500 ml → "1,5"; 240 → "0,24".
export const textoLitros = (ml: number) => String(Math.round(ml / 10) / 100).replace('.', ',');

// Al salir del campo de ml o L: los ml nuevos, o null si no se escribió nada distinto (o no es válido).
export function mlEscritos(texto: string, actuales: number, litros: boolean): number | null {
  if (texto.trim() === (litros ? textoLitros(actuales) : textoGramos(actuales))) return null;
  return litros ? leerLitros(texto) : leerMl(texto);
}

// Ancho del campo de gramos, en veces el tamaño de letra (con dígitos de ancho fijo). Se le da un ancho
// explícito porque en iOS el TextInput no siempre se re-mide cuando el valor cambia con + y −, y cortaba
// el último dígito ("3" en vez de "30"). Un dígito en negrita ocupa un poco más de 0,65: con 0,65 y 0,1 de
// margen, 999 entraba justo y 1000 se veía "100". Por eso 0,7 por dígito y 0,3 de margen.
export const ANCHO_DIGITO = 0.7;
export function anchoGramos(texto: string): number {
  const ancho = [...texto].reduce((total, c) => total + (/\d/.test(c) ? ANCHO_DIGITO : 0.4), 0);
  return Math.max(ancho, 1.4) + 0.3;
}

// "1 milanesa", "1,5 milanesas", "200 g".
export function textoCantidad(alimento: Alimento, cantidad: Cantidad): string {
  if (cantidad.modo === 'gramos') return `${formatearNumeroGramos(cantidad.gramos)} g`;
  if (cantidad.modo === 'ml') {
    return cantidad.litros ? `${textoLitros(cantidad.ml)} L` : `${formatearNumeroGramos(cantidad.ml)} ml`;
  }
  const porcion = porcionDe(alimento, cantidad.porcion);
  if (!porcion) return `${formatearNumeroGramos(gramosDe(alimento, cantidad))} g`;
  return `${formatearDecimal(cantidad.unidades)} ${cantidad.unidades === 1 ? porcion.nombre : porcion.plural}`;
}

// Lo que se ve debajo del nombre en el diario: "1 milanesa · 150 g", "250 ml · 258 g" o "200 g".
export function detalleCantidad(alimento: Alimento, cantidad: Cantidad): string {
  const texto = textoCantidad(alimento, cantidad);
  return cantidad.modo === 'gramos' ? texto : `${texto} · ${formatearNumeroGramos(gramosDe(alimento, cantidad))} g`;
}

function formatearNumeroGramos(g: number): string {
  return String(Math.round(g)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function leerCantidad(x: unknown, alimento: Alimento): Cantidad | null {
  if (typeof x !== 'object' || x === null) return null;
  const c = x as Record<string, unknown>;
  const enRango = (v: unknown, l: { min: number; max: number }) => typeof v === 'number' && v >= l.min && v <= l.max;
  if (c.modo === 'gramos' && enRango(c.gramos, LIMITES_CANTIDAD.gramos))
    return { modo: 'gramos', gramos: c.gramos as number };
  // En ml, sólo si el alimento es líquido.
  if (c.modo === 'ml' && alimento.liquido && enRango(c.ml, LIMITES_CANTIDAD.ml)) {
    return { modo: 'ml', ml: c.ml as number, litros: c.litros === true };
  }
  if (
    c.modo === 'unidades' &&
    enRango(c.unidades, LIMITES_CANTIDAD.unidades) &&
    Number.isInteger(c.porcion) &&
    porcionDe(alimento, c.porcion as number) !== undefined
  ) {
    return { modo: 'unidades', unidades: c.unidades as number, porcion: c.porcion as number };
  }
  return null;
}
