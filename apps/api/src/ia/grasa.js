// Validación de lo que devuelve la IA para la grasa corporal con foto. Funciones puras.
// Si la IA dice que no se puede estimar (desnudez, alguien que parece menor, sin una persona o no se ve), no
// hay números: se responde con un mensaje claro y respetuoso, aunque la IA haya mandado un rango igual.
const { z } = require('zod');
const { ErrorIa } = require('./proveedor');

// Lo posible en una persona (en %). Afuera, es un error de la IA.
const GRASA_POSIBLE = { min: 3, max: 60 };
// El rango tiene que decir algo: ni un número solo ni más de 12 puntos.
const ANCHO = { min: 2, max: 12 };

const MENSAJES_SIN_ESTIMAR = {
  desnudez: 'No podemos usar estas fotos. Sacalas con ropa de gimnasio, de playa o ropa interior.',
  menor: 'No podemos estimar con estas fotos: la estimación con foto es solo para mayores de 18 años.',
  'sin-persona':
    'No encontramos a una persona en las fotos. Sacá una de frente y otra de costado, solo vos y con el torso a la vista.',
  'no-se-ve': 'No se te ve bien en las fotos. Probá con buena luz, ropa ajustada y el torso entero en la foto.',
};

// Los rechazos por fotos que no sirven (no hay una persona, no se ve bien o no se ve el torso) no cuentan para el
// límite de estimaciones del mes: es un error al sacarlas. La desnudez, alguien que parece menor y la negativa del
// modelo sí cuentan. Todos los rechazos, de cualquier tipo, tienen además un tope propio por mes.
const MOTIVOS_SIN_CONTAR = ['sin-persona', 'no-se-ve'];
const LIMITE_RECHAZOS_GRASA_MES = 6;
const MENSAJE_MAXIMO_INTENTOS = 'Llegaste al máximo de intentos de este mes';

// La IA miró las fotos y no estima. tipo 'rechazo' (422) con el mensaje para el usuario (ver rutasIa.js).
class SinEstimar extends ErrorIa {
  constructor(motivo) {
    super('rechazo', `La IA no estimó la grasa (${motivo})`);
    this.motivo = motivo;
    this.mensajeUsuario = MENSAJES_SIN_ESTIMAR[motivo];
  }
}

const esquemaGrasa = z.object({
  estado: z.enum(['ok', ...Object.keys(MENSAJES_SIN_ESTIMAR)]),
  desde: z.number(),
  hasta: z.number(),
});

// { grasa: { desde, hasta } } en % enteros. Tira SinEstimar si la IA no estimó, y ErrorIa 'formato' si la
// respuesta no sirve (no es un objeto o el rango no es posible).
function leerResultadoGrasa(datos) {
  if (!datos || typeof datos !== 'object') throw new ErrorIa('formato', 'La IA no devolvió la grasa');
  const r = esquemaGrasa.safeParse(datos);
  if (!r.success) throw new ErrorIa('formato', 'La IA devolvió la grasa con otro formato');
  const { estado, desde, hasta } = r.data;
  if (estado !== 'ok') throw new SinEstimar(estado);
  const abajo = Math.round(Math.min(desde, hasta));
  const arriba = Math.round(Math.max(desde, hasta));
  if (abajo < GRASA_POSIBLE.min || arriba > GRASA_POSIBLE.max || arriba - abajo > ANCHO.max) {
    throw new ErrorIa('formato', 'La IA devolvió un rango de grasa que no es posible');
  }
  // Un rango muy angosto promete de más: se abre a lo mínimo, de los dos lados.
  const falta = Math.max(0, ANCHO.min - (arriba - abajo));
  return {
    grasa: {
      desde: Math.max(GRASA_POSIBLE.min, abajo - Math.ceil(falta / 2)),
      hasta: Math.min(GRASA_POSIBLE.max, arriba + Math.floor(falta / 2)),
    },
  };
}

// Si un rechazo (ErrorIa 'rechazo': SinEstimar o la negativa del modelo) cuenta para el límite de estimaciones.
const rechazoCuentaParaElLimite = (error) => !MOTIVOS_SIN_CONTAR.includes(error?.motivo);

module.exports = {
  ANCHO,
  GRASA_POSIBLE,
  LIMITE_RECHAZOS_GRASA_MES,
  MENSAJE_MAXIMO_INTENTOS,
  MENSAJES_SIN_ESTIMAR,
  MOTIVOS_SIN_CONTAR,
  SinEstimar,
  leerResultadoGrasa,
  rechazoCuentaParaElLimite,
};
