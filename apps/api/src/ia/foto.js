// Validación de lo que devuelve la IA para la foto de un plato. Funciones puras.
const { z } = require('zod');
const { ErrorIa } = require('./proveedor');

// Mismas comidas que la app (apps/mobile/src/lib/comida/diario.ts).
const COMIDAS = ['desayuno', 'almuerzo', 'merienda', 'cena', 'snacks'];

const MAXIMO_ITEMS = 20;
const ESTADOS = ['crudo', 'cocido', 'no-aplica'];
// Un plato compuesto: de 2 a 8 ingredientes. El plato pasa a ser su suma, salvo que sus gramos se alejen más
// de ±40 % de los que estimó la IA para el plato (entonces algo salió mal y se descartan).
const INGREDIENTES = { minimo: 2, maximo: 8, margenGramos: 0.4 };

// Rangos razonables para una porción: lo que se sale de acá se descarta.
const esquemaItem = z.object({
  nombre: z.string().trim().min(1).max(60),
  gramos: z.number().positive().max(3000),
  kcal: z.number().min(0).max(5000),
  proteinas: z.number().min(0).max(500),
  carbos: z.number().min(0).max(500),
  grasas: z.number().min(0).max(500),
  confianza: z.number().min(0).max(1),
});

const esquemaIngrediente = z.object({
  nombre: z.string().trim().min(1).max(60),
  gramos: z.number().positive().max(3000),
  estado: z.enum(ESTADOS),
  kcal: z.number().min(0).max(5000),
  proteinas: z.number().min(0).max(500),
  carbos: z.number().min(0).max(500),
  grasas: z.number().min(0).max(500),
});

const redondear = (n, decimales) => Math.round(n * 10 ** decimales) / 10 ** decimales;

const redondearValores = (x) => ({
  gramos: Math.round(x.gramos),
  kcal: Math.round(x.kcal),
  proteinas: redondear(x.proteinas, 1),
  carbos: redondear(x.carbos, 1),
  grasas: redondear(x.grasas, 1),
});

function redondearItem(item) {
  return { nombre: item.nombre, ...redondearValores(item), confianza: redondear(item.confianza, 2) };
}

// Los ingredientes de un plato compuesto, o null si no tiene o no son confiables: con uno inválido, menos de
// 2 o más de 8, o si sus gramos no suman los del plato, se descartan todos y el plato queda entero.
// Lo mismo con el motivo, para probar-ia: { ingredientes, motivo } con motivo null si se aceptaron.
function revisarIngredientes(datos, gramosPlato) {
  const descartados = (motivo) => ({ ingredientes: null, motivo });
  if (!Array.isArray(datos)) return descartados('no vino una lista');
  if (datos.length === 0) return descartados('sin ingredientes');
  const leidos = datos.map((i) => esquemaIngrediente.safeParse(i));
  const invalido = leidos.findIndex((r) => !r.success);
  if (invalido >= 0) return descartados(`el ingrediente ${invalido + 1} es inválido`);
  if (leidos.length < INGREDIENTES.minimo || leidos.length > INGREDIENTES.maximo) {
    return descartados(`son ${leidos.length} (van de ${INGREDIENTES.minimo} a ${INGREDIENTES.maximo})`);
  }
  const ingredientes = leidos.map(({ data }) => ({ nombre: data.nombre, estado: data.estado, ...redondearValores(data) }));
  const suma = ingredientes.reduce((total, i) => total + i.gramos, 0);
  if (Math.abs(suma - gramosPlato) > gramosPlato * INGREDIENTES.margenGramos) {
    const margen = Math.round(INGREDIENTES.margenGramos * 100);
    return descartados(`suman ${suma} g y el plato tiene ${gramosPlato} g (más de ±${margen} %)`);
  }
  if (ingredientes.some((i) => i.gramos === 0)) return descartados('alguno queda en 0 g');
  return { ingredientes, motivo: null };
}

const leerIngredientes = (datos, gramosPlato) => revisarIngredientes(datos, gramosPlato).ingredientes;

// Gramos, kcal y macros de un plato compuesto: la suma de sus ingredientes ya redondeados.
function sumaIngredientes(ingredientes) {
  const suma = (campo) => ingredientes.reduce((total, i) => total + i[campo], 0);
  return {
    gramos: suma('gramos'),
    kcal: suma('kcal'),
    proteinas: redondear(suma('proteinas'), 1),
    carbos: redondear(suma('carbos'), 1),
    grasas: redondear(suma('grasas'), 1),
  };
}

// El total se calcula acá (no se le cree a la IA): suma de los ítems ya redondeados.
function totalFoto(items) {
  const suma = (campo) => items.reduce((total, item) => total + item[campo], 0);
  return {
    gramos: suma('gramos'),
    kcal: suma('kcal'),
    proteinas: redondear(suma('proteinas'), 1),
    carbos: redondear(suma('carbos'), 1),
    grasas: redondear(suma('grasas'), 1),
  };
}

// { items, total }. Descarta los ítems inválidos; tira ErrorIa si no vino una lista.
function leerResultadoFoto(datos) {
  if (!datos || !Array.isArray(datos.items)) throw new ErrorIa('formato', 'La IA no devolvió la lista de ítems');
  // `ingredientes` va solo en los platos compuestos: la app vieja lo ignora.
  const items = datos.items
    .map((item) => ({ item, r: esquemaItem.safeParse(item) }))
    .filter(({ r }) => r.success)
    .map(({ item, r }) => {
      const redondeado = redondearItem(r.data);
      const ingredientes = leerIngredientes(item.ingredientes, redondeado.gramos);
      return ingredientes ? { ...redondeado, ...sumaIngredientes(ingredientes), ingredientes } : redondeado;
    })
    .slice(0, MAXIMO_ITEMS);
  return { items, total: totalFoto(items) };
}

module.exports = { COMIDAS, INGREDIENTES, MAXIMO_ITEMS, leerResultadoFoto, revisarIngredientes, totalFoto };
