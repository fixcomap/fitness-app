// Validación de lo que devuelve la IA para la foto de una tabla nutricional. Funciones puras.
// La IA copia la tabla tal como está (cada 100 o por porción) y la cuenta para pasarla a 100 g o 100 ml se
// hace acá, no se le pide al modelo. Si las kcal cierran con los macros y los rangos lo revisa la app, que se
// los muestra al usuario para que los corrija antes de guardar.
const { z } = require('zod');
const { ErrorIa } = require('./proveedor');

const UNIDADES = ['g', 'ml'];
const BASES = ['cada100', 'porcion'];
const KJ_POR_KCAL = 4.184;
// Lo que la app acepta como porción (apps/mobile/src/lib/comida/propios.ts, LIMITES_ALIMENTO.porcionGramos).
const PORCION = { min: 1, max: 2000 };
// Más que esto no es un número leído de una etiqueta: es un error de lectura.
const MAXIMO_VALOR = 10000;

const valor = z.number().min(0).max(MAXIMO_VALOR);
const texto = (maximo) =>
  z
    .string()
    .trim()
    .transform((t) => t.slice(0, maximo));

const esquemaTabla = z.object({
  esTabla: z.literal(true),
  nombre: texto(60),
  marca: texto(40),
  unidad: z.enum(UNIDADES),
  base: z.enum(BASES),
  porcion: z.number().min(PORCION.min).max(PORCION.max).nullable(),
  kcal: valor.nullable(),
  kj: valor.nullable(),
  proteinas: valor,
  carbos: valor,
  grasas: valor,
});

const redondear1 = (n) => Math.round(n * 10) / 10;

// { tabla } con los valores cada 100 g (o 100 ml si unidad es 'ml'), o { tabla: null } si en la foto no hay una
// tabla que se pueda leer: no es una tabla, faltan las kcal, o es por porción sin decir cuánto pesa.
// Tira ErrorIa si no vino un objeto.
function leerResultadoTabla(datos) {
  if (!datos || typeof datos !== 'object') throw new ErrorIa('formato', 'La IA no devolvió la tabla');
  const r = esquemaTabla.safeParse(datos);
  if (!r.success) return { tabla: null };
  const t = r.data;
  const kcal = t.kcal ?? (t.kj === null ? null : t.kj / KJ_POR_KCAL);
  if (kcal === null) return { tabla: null };
  if (t.base === 'porcion' && t.porcion === null) return { tabla: null };
  const factor = t.base === 'porcion' ? 100 / t.porcion : 1;
  return {
    tabla: {
      nombre: t.nombre,
      marca: t.marca,
      unidad: t.unidad,
      // Cómo venía la etiqueta, para que la app diga si se convirtió.
      base: t.base,
      porcion: t.porcion === null ? null : redondear1(t.porcion),
      kcal: Math.round(kcal * factor),
      proteinas: redondear1(t.proteinas * factor),
      carbos: redondear1(t.carbos * factor),
      grasas: redondear1(t.grasas * factor),
    },
  };
}

module.exports = { BASES, KJ_POR_KCAL, PORCION, UNIDADES, leerResultadoTabla };
