// Grasa corporal con foto (Premium, solo mayores de 18): dos fotos, de frente y de costado, que la IA mira para
// estimar un rango (POST /cuerpo/grasa). Las fotos se achican en el celu, se mandan y se borran: no las guardamos
// en el celu, ni en el servidor, ni en la copia en la nube (el proveedor de IA puede conservarlas hasta 30 días). Se guarda solo el rango y la fecha, en este celu.
// Se muestra junto a la de la cinta (Marina + Deurenberg), como una estimación más, sin "bien" ni "mal".
// Funciones puras; lo nativo (achicar y borrar las fotos) está en grasaFotoNativo.ts.
import { ErrorApi } from './api';
import { rangoValido, type RangoGrasaFoto } from './respuestaGrasa';

export { leerRespuestaGrasa, type RangoGrasaFoto } from './respuestaGrasa';

export const EDAD_MINIMA_GRASA_FOTO = 18;

// La opción aparece solo si la edad del perfil es de 18 o más.
export const mostrarGrasaFoto = (edad: number) => Number.isFinite(edad) && edad >= EDAD_MINIMA_GRASA_FOTO;

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export const LIMITE_GRASA_FOTO_MES = 2; // el de la API (IA_LIMITE_GRASA_MES), para contarlo antes de sacar las fotos

export interface EstimacionFoto extends RangoGrasaFoto {
  id: string;
  dia: string; // 'AAAA-MM-DD', una por día
  medido: string; // ISO
}

// Guarda la estimación del día (si ya había una ese día, la reemplaza con el mismo id).
export function anotarEstimacionFoto(
  lista: readonly EstimacionFoto[],
  rango: RangoGrasaFoto,
  dia: string,
  medido: string,
  id: string,
): EstimacionFoto[] {
  const anterior = lista.find((e) => e.dia === dia);
  const nueva: EstimacionFoto = { id: anterior?.id ?? id, dia, medido, desde: rango.desde, hasta: rango.hasta };
  return [...lista.filter((e) => e.dia !== dia), nueva].sort((a, b) => a.dia.localeCompare(b.dia));
}

export const borrarEstimacionFoto = (lista: readonly EstimacionFoto[], id: string) => lista.filter((e) => e.id !== id);

// Lo guardado, validado: solo el rango, el día y la hora. Una por día (la más nueva), ordenadas por día.
export function leerEstimacionesFoto(datos: unknown): EstimacionFoto[] {
  if (!Array.isArray(datos)) return [];
  const porDia = new Map<string, EstimacionFoto>();
  for (const e of datos) {
    if (!e || typeof e !== 'object') continue;
    const { id, dia, medido, desde, hasta } = e as Record<string, unknown>;
    if (typeof id !== 'string' || typeof dia !== 'string' || !DIA.test(dia)) continue;
    if (typeof medido !== 'string' || Number.isNaN(Date.parse(medido)) || !rangoValido(desde, hasta)) continue;
    const otra = porDia.get(dia);
    if (!otra || medido > otra.medido) porDia.set(dia, { id, dia, medido, desde: desde as number, hasta: hasta as number });
  }
  return [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}

// Cuántas se hicieron en el mes de `hoy` ('AAAA-MM-DD'), para avisar antes de sacar las fotos.
export const usadasEnElMes = (lista: readonly EstimacionFoto[], hoy: string) =>
  lista.filter((e) => e.dia.slice(0, 7) === hoy.slice(0, 7)).length;

// "entre 15 y 19 %"
export const textoRangoFoto = ({ desde, hasta }: RangoGrasaFoto) => `entre ${desde} y ${hasta} %`;

export const ACLARACION_GRASA_FOTO = 'Estimación de la IA con tus fotos: es aproximada, no un estudio médico.';

// La pantalla de antes de sacar las fotos.
export const PASOS_FOTO_GRASA: readonly { icono: 'shirt-outline' | 'body-outline' | 'sunny-outline' | 'trash-outline'; texto: string }[] = [
  {
    icono: 'shirt-outline',
    texto:
      'Con ropa de gimnasio, de playa o ropa interior: un hombre puede estar sin remera y una mujer, en corpiño, top o bikini. Nunca sin ropa.',
  },
  { icono: 'body-outline', texto: 'Dos fotos: una de frente y otra de costado, parado derecho y relajado, con el torso entero.' },
  { icono: 'sunny-outline', texto: 'Con buena luz, de frente a la luz, y un fondo despejado.' },
  {
    icono: 'trash-outline',
    texto:
      'Nosotros no guardamos las fotos. Las procesa nuestro proveedor de IA (Anthropic), que puede conservarlas hasta 30 días por seguridad y después las borra.',
  },
];

const FALLO = 'No pudimos estimar la grasa. Probá de nuevo en un momento.';
const SIN_CONEXION = 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.';

// Qué mostrar si falla. Los motivos de la API (fotos sin ropa, alguien que parece menor, sin una persona, el
// límite del mes, el tope de intentos rechazados) llegan con su mensaje y se muestran tal cual.
export function errorGrasaFoto(error: unknown): string {
  if (!(error instanceof ErrorApi)) return FALLO;
  switch (error.tipo) {
    case 'limite':
    case 'no-disponible':
    case 'sin-url':
      return error.message;
    case 'red':
    case 'tiempo':
      return SIN_CONEXION;
    case 'pedido':
      return error.status === 422 ? error.message : 'No pudimos usar estas fotos. Probá sacarlas de nuevo.';
    default:
      return FALLO;
  }
}
