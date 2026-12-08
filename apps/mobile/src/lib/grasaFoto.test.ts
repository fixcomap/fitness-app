import { ErrorApi } from './api';
import {
  anotarEstimacionFoto,
  borrarEstimacionFoto,
  errorGrasaFoto,
  leerEstimacionesFoto,
  leerRespuestaGrasa,
  mostrarGrasaFoto,
  PASOS_FOTO_GRASA,
  textoRangoFoto,
  usadasEnElMes,
  type EstimacionFoto,
} from './grasaFoto';

const estimacion = (dia: string, desde = 15, hasta = 19, id = dia): EstimacionFoto => ({
  id,
  dia,
  medido: `${dia}T10:00:00.000Z`,
  desde,
  hasta,
});

test('mostrarGrasaFoto: solo con 18 años o más según el perfil', () => {
  expect(mostrarGrasaFoto(17)).toBe(false);
  expect(mostrarGrasaFoto(18)).toBe(true);
  expect(mostrarGrasaFoto(45)).toBe(true);
  expect(mostrarGrasaFoto(Number.NaN)).toBe(false);
});

test('leerRespuestaGrasa: si la respuesta marca desnudez (o trae un error), nunca da el número aunque venga', () => {
  expect(leerRespuestaGrasa({ estado: 'desnudez', grasa: { desde: 15, hasta: 19 } })).toBeNull();
  expect(leerRespuestaGrasa({ estado: 'menor', grasa: { desde: 15, hasta: 19 } })).toBeNull();
  expect(leerRespuestaGrasa({ error: 'No podemos usar estas fotos.', grasa: { desde: 15, hasta: 19 } })).toBeNull();
  expect(leerRespuestaGrasa({ estado: 'ok', grasa: { desde: 15, hasta: 19 } })).toEqual({ desde: 15, hasta: 19 });
});

test('leerRespuestaGrasa: el rango de la API, o null si no es posible', () => {
  expect(leerRespuestaGrasa({ grasa: { desde: 15, hasta: 19 } })).toEqual({ desde: 15, hasta: 19 });
  for (const malo of [null, {}, { grasa: null }, { grasa: { desde: 19, hasta: 15 } }, { grasa: { desde: 1, hasta: 5 } }, { grasa: { desde: 15.5, hasta: 19 } }]) {
    expect(leerRespuestaGrasa(malo)).toBeNull();
  }
});

test('anotar: una por día (la del mismo día se reemplaza con su id), ordenadas; borrar por id', () => {
  let lista = anotarEstimacionFoto([], { desde: 20, hasta: 24 }, '2026-12-08', '2026-12-08T10:00:00.000Z', 'a');
  lista = anotarEstimacionFoto(lista, { desde: 21, hasta: 25 }, '2026-11-02', '2026-11-02T10:00:00.000Z', 'b');
  lista = anotarEstimacionFoto(lista, { desde: 19, hasta: 23 }, '2026-12-08', '2026-12-08T18:00:00.000Z', 'c');
  expect(lista).toEqual([
    { id: 'b', dia: '2026-11-02', medido: '2026-11-02T10:00:00.000Z', desde: 21, hasta: 25 },
    { id: 'a', dia: '2026-12-08', medido: '2026-12-08T18:00:00.000Z', desde: 19, hasta: 23 },
  ]);
  expect(borrarEstimacionFoto(lista, 'b').map((e) => e.id)).toEqual(['a']);
});

test('leerEstimacionesFoto: solo el rango, el día y la hora; descarta lo inválido y lo de más', () => {
  const guardadas = [
    estimacion('2026-12-01'),
    { ...estimacion('2026-12-01', 16, 20, 'x'), medido: '2026-12-01T20:00:00.000Z' }, // la más nueva del día
    { ...estimacion('2026-11-15'), foto: 'base64...' }, // un campo de más no se lee
    { ...estimacion('2026-11-10'), desde: 2 },
    { ...estimacion('ayer') },
    null,
  ];
  expect(leerEstimacionesFoto(guardadas)).toEqual([
    estimacion('2026-11-15'),
    { ...estimacion('2026-12-01', 16, 20, 'x'), medido: '2026-12-01T20:00:00.000Z' },
  ]);
  expect(leerEstimacionesFoto('nada')).toEqual([]);
});

test('usadasEnElMes cuenta las del mes de hoy', () => {
  const lista = [estimacion('2026-11-30'), estimacion('2026-12-01'), estimacion('2026-12-08')];
  expect(usadasEnElMes(lista, '2026-12-20')).toBe(2);
  expect(usadasEnElMes(lista, '2027-01-02')).toBe(0);
});

test('textos neutrales: el rango sin "bien" ni "mal"', () => {
  expect(textoRangoFoto({ desde: 15, hasta: 19 })).toBe('entre 15 y 19 %');
});

test('la pantalla de antes: ropa (nunca sin ropa), frente y costado, luz y que la foto no se guarda', () => {
  const texto = PASOS_FOTO_GRASA.map((p) => p.texto).join(' ');
  expect(texto).toMatch(/ropa de gimnasio, de playa o ropa interior/);
  expect(texto).toMatch(/un hombre puede estar sin remera/);
  expect(texto).toMatch(/corpiño, top o bikini/);
  expect(texto).toMatch(/Nunca sin ropa/);
  expect(texto).toMatch(/de frente y otra de costado/);
  expect(texto).toMatch(/buena luz/);
  expect(texto).toContain(
    'Nosotros no guardamos las fotos. Las procesa nuestro proveedor de IA (Anthropic), que puede conservarlas hasta 30 días por seguridad y después las borra.',
  );
});

test('errorGrasaFoto: el motivo de la API (422) y el límite del mes, tal cual; sin conexión, reintentar', () => {
  const menor = new ErrorApi('pedido', 'No podemos estimar con estas fotos: la estimación con foto es solo para mayores de 18 años.', 422);
  expect(errorGrasaFoto(menor)).toBe(menor.message);
  const limite = new ErrorApi('limite', 'Llegaste al límite de 2 estimaciones de grasa con foto por mes.', 429);
  expect(errorGrasaFoto(limite)).toBe(limite.message);
  const intentos = new ErrorApi('limite', 'Llegaste al máximo de intentos de este mes', 429);
  expect(errorGrasaFoto(intentos)).toBe('Llegaste al máximo de intentos de este mes');
  expect(errorGrasaFoto(new ErrorApi('red', 'x'))).toMatch(/conexión/);
  expect(errorGrasaFoto(new ErrorApi('pedido', 'x', 400))).toMatch(/sacarlas de nuevo/);
  expect(errorGrasaFoto(new Error('x'))).toMatch(/No pudimos estimar/);
});
