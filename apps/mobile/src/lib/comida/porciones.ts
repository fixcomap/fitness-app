// Cuánto se come de un alimento (en unidades o en gramos) y sus kcal y macros.
import { esPlato, gramosPlato, MAXIMO_GRAMOS_PLATO, minimoGramosPlato, type Alimento, type Nutrientes } from './alimentos';

export type Cantidad =
  | { modo: 'unidades'; unidades: number; porcion: number } // porcion: índice en alimento.porciones
  | { modo: 'gramos'; gramos: number };

export const LIMITES_CANTIDAD = {
  unidades: { min: 0.5, max: 20, paso: 0.5 },
  // desde 1 g: 5 ml de aceite son 4,6 g. El + y − van de a 5 hasta 100 g y de a 10 desde ahí (ver cambiarCantidad).
  gramos: { min: 1, max: 2000, pasoFino: 5, hastaPasoFino: 100, paso: 10 },
} as const;

const redondear = (x: number, paso: number) => Math.round(x / paso) * paso;
const acotar = (x: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, x));
// El siguiente múltiplo de paso hacia arriba o hacia abajo: 155 g + → 160 g, − → 150 g.
const siguiente = (x: number, paso: number, sentido: 1 | -1) =>
  sentido > 0 ? (Math.floor(x / paso + 1e-9) + 1) * paso : (Math.ceil(x / paso - 1e-9) - 1) * paso;

// Lo que se propone al elegir un alimento: 1 unidad si tiene porciones, si no 100 g. Un plato, entero.
export function cantidadInicial(alimento: Alimento): Cantidad {
  if (esPlato(alimento)) return { modo: 'gramos', gramos: gramosPlato(alimento.ingredientes) };
  return alimento.porciones.length > 0
    ? { modo: 'unidades', unidades: 1, porcion: 0 }
    : { modo: 'gramos', gramos: 100 };
}

export function gramosDe(alimento: Alimento, cantidad: Cantidad): number {
  if (cantidad.modo === 'gramos') return cantidad.gramos;
  const porcion = alimento.porciones[cantidad.porcion];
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
  if (!alimento.porciones[porcion]) return cantidad;
  const unidades = cantidad.modo === 'unidades' ? cantidad.unidades : 1;
  return { modo: 'unidades', unidades, porcion };
}

// Pasar de unidades a gramos (o al revés) manteniendo más o menos lo mismo.
export function cambiarModo(alimento: Alimento, cantidad: Cantidad, modo: Cantidad['modo']): Cantidad {
  if (cantidad.modo === modo) return cantidad;
  if (modo === 'gramos') {
    return { modo: 'gramos', gramos: acotar(redondear(gramosDe(alimento, cantidad), 5), LIMITES_CANTIDAD.gramos) };
  }
  const porcion = alimento.porciones[0];
  if (!porcion) return cantidad; // sin porciones, sólo gramos
  const unidades = acotar(redondear(gramosDe(alimento, cantidad) / porcion.gramos, 0.5), LIMITES_CANTIDAD.unidades);
  return { modo: 'unidades', unidades, porcion: 0 };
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

// Ancho del campo de gramos, en veces el tamaño de letra (con dígitos de ancho fijo). Se le da un ancho
// explícito porque en iOS el TextInput no siempre se re-mide cuando el valor cambia con + y −, y cortaba
// el último dígito ("3" en vez de "30").
export function anchoGramos(texto: string): number {
  const ancho = [...texto].reduce((total, c) => total + (/\d/.test(c) ? 0.65 : 0.35), 0);
  return Math.max(ancho, 1.3) + 0.1;
}

// "1 milanesa", "1,5 milanesas", "200 g".
export function textoCantidad(alimento: Alimento, cantidad: Cantidad): string {
  if (cantidad.modo === 'gramos') return `${formatearNumeroGramos(cantidad.gramos)} g`;
  const porcion = alimento.porciones[cantidad.porcion];
  if (!porcion) return `${formatearNumeroGramos(gramosDe(alimento, cantidad))} g`;
  return `${formatearDecimal(cantidad.unidades)} ${cantidad.unidades === 1 ? porcion.nombre : porcion.plural}`;
}

// Lo que se ve debajo del nombre en el diario: "1 milanesa · 150 g" o "200 g".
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
  if (
    c.modo === 'unidades' &&
    enRango(c.unidades, LIMITES_CANTIDAD.unidades) &&
    Number.isInteger(c.porcion) &&
    alimento.porciones[c.porcion as number] !== undefined
  ) {
    return { modo: 'unidades', unidades: c.unidades as number, porcion: c.porcion as number };
  }
  return null;
}
