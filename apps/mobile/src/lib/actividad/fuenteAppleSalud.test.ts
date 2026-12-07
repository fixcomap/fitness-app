import type { EstadoPermiso, FuenteActividad } from './FuenteActividad';
import { crearFuenteAppleSalud, PEDIDO_HECHO, PEDIDO_PENDIENTE, type ApiSaludPasos } from './fuenteAppleSalud';

interface Opciones {
  disponible?: boolean;
  estadoPedido?: number;
  muestras?: { fecha: Date; pasos: number }[];
  falla?: boolean;
}

const sumarEntre = (muestras: { fecha: Date; pasos: number }[], desde: number, hasta: number) =>
  muestras.filter((m) => m.fecha.getTime() >= desde && m.fecha.getTime() < hasta).reduce((t, m) => t + m.pasos, 0);

// Salud en memoria: suma las muestras como lo haría el iPhone.
function crearApiFalsa(opciones: Opciones = {}) {
  const { disponible = true, muestras = [], falla = false } = opciones;
  let estadoPedido = opciones.estadoPedido ?? PEDIDO_PENDIENTE;
  const api = {
    isHealthDataAvailableAsync: jest.fn(async () => disponible),
    getRequestStatusForAuthorization: jest.fn(async () => estadoPedido),
    requestAuthorization: jest.fn(async () => {
      estadoPedido = PEDIDO_HECHO;
      return true;
    }),
    queryStatisticsForQuantity: jest.fn(async (_tipo, _est, { filter }) => {
      if (falla) throw new Error('falló la lectura');
      const pasos = sumarEntre(muestras, filter.date.startDate.getTime(), filter.date.endDate.getTime());
      return pasos > 0 ? { sumQuantity: { quantity: pasos } } : {};
    }),
    // Como Salud, devuelve sólo los intervalos que tienen datos.
    queryStatisticsCollectionForQuantity: jest.fn(async (_tipo, _est, ancla, { minute }, { filter }) => {
      if (falla) throw new Error('falló la lectura');
      const largo = minute * 60_000;
      const grupos = [];
      for (let t = ancla.getTime(); t < filter.date.endDate.getTime(); t += largo) {
        const pasos = sumarEntre(muestras, t, t + largo);
        if (pasos > 0) grupos.push({ sumQuantity: { quantity: pasos }, startDate: new Date(t) });
      }
      return grupos;
    }),
  } satisfies ApiSaludPasos;
  return api;
}

function crearPodometro(opciones: { disponible?: boolean; permiso?: EstadoPermiso; pasos?: number } = {}) {
  const { disponible = true, permiso = 'concedido', pasos = 0 } = opciones;
  return {
    nombre: 'Podómetro',
    disponible: jest.fn(async () => disponible),
    permiso: jest.fn(async () => permiso),
    pedirPermiso: jest.fn(async (): Promise<EstadoPermiso> => 'concedido'),
    pasosEntre: jest.fn(async () => pasos),
  } satisfies FuenteActividad;
}

const hora = (h: number, m = 0) => new Date(2026, 11, 7, h, m);

describe('fuente Apple Salud', () => {
  test('lee los pasos de Salud entre dos fechas', async () => {
    const api = crearApiFalsa({ estadoPedido: PEDIDO_HECHO, muestras: [{ fecha: hora(9), pasos: 1200 }, { fecha: hora(15), pasos: 800 }] });
    const fuente = crearFuenteAppleSalud(api, crearPodometro(), jest.fn());
    expect(await fuente.disponible()).toBe(true);
    expect(fuente.nombre).toBe('Apple Salud');
    expect(await fuente.pasosEntre(hora(0), hora(23))).toBe(2000);
    expect(await fuente.pasosEntre(hora(10), hora(23))).toBe(800);
    expect(api.queryStatisticsForQuantity).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierStepCount',
      ['cumulativeSum'],
      { filter: { date: { startDate: hora(10), endDate: hora(23) } }, unit: 'count' },
    );
  });

  test('solo pide leer pasos, y el permiso sale de si ya se preguntó', async () => {
    const api = crearApiFalsa();
    const fuente = crearFuenteAppleSalud(api, crearPodometro(), jest.fn());
    expect(await fuente.permiso()).toBe('sin-preguntar');
    expect(await fuente.pedirPermiso()).toBe('concedido');
    expect(api.requestAuthorization).toHaveBeenCalledWith({ toRead: ['HKQuantityTypeIdentifierStepCount'] });
    expect(await fuente.permiso()).toBe('concedido');
  });

  test('pasos por intervalos en una sola consulta, ubicados por su hora', async () => {
    const api = crearApiFalsa({ estadoPedido: PEDIDO_HECHO, muestras: [{ fecha: hora(9, 5), pasos: 300 }, { fecha: hora(9, 50), pasos: 100 }] });
    const fuente = crearFuenteAppleSalud(api, crearPodometro(), jest.fn());
    expect(await fuente.pasosPorIntervalos!(hora(9), hora(10), 15)).toEqual([300, 0, 0, 100]);
    expect(api.queryStatisticsCollectionForQuantity).toHaveBeenCalledTimes(1);
  });

  test('si Salud da 0 (iOS no avisa si negó la lectura), usa el podómetro si ya tiene permiso', async () => {
    const api = crearApiFalsa({ estadoPedido: PEDIDO_HECHO });
    const conPermiso = crearPodometro({ pasos: 4321 });
    expect(await crearFuenteAppleSalud(api, conPermiso, jest.fn()).pasosEntre(hora(0), hora(12))).toBe(4321);
    // sin el permiso del podómetro no lo pregunta: quedan los 0 de Salud
    const sinPermiso = crearPodometro({ permiso: 'sin-preguntar', pasos: 4321 });
    expect(await crearFuenteAppleSalud(api, sinPermiso, jest.fn()).pasosEntre(hora(0), hora(12))).toBe(0);
    expect(sinPermiso.pasosEntre).not.toHaveBeenCalled();
    expect(sinPermiso.pedirPermiso).not.toHaveBeenCalled();
  });

  test('sin Salud (Expo Go, simulador o el módulo no cargó) usa el podómetro para todo', async () => {
    for (const api of [null, crearApiFalsa({ disponible: false })]) {
      const podometro = crearPodometro({ permiso: 'sin-preguntar', pasos: 500 });
      const abrir = jest.fn();
      const fuente = crearFuenteAppleSalud(api, podometro, abrir);
      expect(await fuente.disponible()).toBe(true);
      expect(fuente.nombre).toBe('Podómetro');
      expect(await fuente.permiso()).toBe('sin-preguntar');
      expect(await fuente.pedirPermiso()).toBe('concedido');
      expect(podometro.pedirPermiso).toHaveBeenCalled();
      expect(await fuente.pasosEntre(hora(0), hora(12))).toBe(500);
      expect(await fuente.pasosPorIntervalos!(hora(9), hora(10), 30)).toEqual([500, 500]);
      fuente.abrirAjustes!();
      expect(abrir).toHaveBeenCalledWith('ajustes');
    }
  });

  test('si preguntar si Salud está falla, no rompe y reintenta la próxima vez', async () => {
    const api = crearApiFalsa({ estadoPedido: PEDIDO_HECHO, muestras: [{ fecha: hora(9), pasos: 10 }] });
    api.isHealthDataAvailableAsync.mockRejectedValueOnce(new Error('sin módulo'));
    const fuente = crearFuenteAppleSalud(api, crearPodometro({ pasos: 7 }), jest.fn());
    expect(await fuente.pasosEntre(hora(0), hora(12))).toBe(7);
    expect(await fuente.pasosEntre(hora(0), hora(12))).toBe(10);
  });

  test('si la lectura de Salud falla, tira error (leerPasos de consultas.ts lo atrapa)', async () => {
    const fuente = crearFuenteAppleSalud(crearApiFalsa({ estadoPedido: PEDIDO_HECHO, falla: true }), crearPodometro(), jest.fn());
    await expect(fuente.pasosEntre(hora(0), hora(12))).rejects.toThrow('falló la lectura');
  });

  test('abrir ajustes abre la app Salud', async () => {
    const abrir = jest.fn();
    const fuente = crearFuenteAppleSalud(crearApiFalsa(), crearPodometro(), abrir);
    await fuente.disponible();
    fuente.abrirAjustes!();
    expect(abrir).toHaveBeenCalledWith('salud');
  });

  test('rangos vacíos o al revés: 0 sin consultar', async () => {
    const api = crearApiFalsa({ estadoPedido: PEDIDO_HECHO });
    const fuente = crearFuenteAppleSalud(api, crearPodometro(), jest.fn());
    expect(await fuente.pasosEntre(hora(12), hora(9))).toBe(0);
    expect(await fuente.pasosPorIntervalos!(hora(12), hora(9), 15)).toEqual([]);
    expect(api.queryStatisticsForQuantity).not.toHaveBeenCalled();
  });
});
