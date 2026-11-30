import { SdkAvailabilityStatus } from 'react-native-health-connect';

import { crearFuenteHealthConnect, SDK_DISPONIBLE, type ApiHealthConnect, type MarcaPermiso } from './fuenteHealthConnect';

const PASOS = { accessType: 'read', recordType: 'Steps' };

interface Opciones {
  estadoSdk?: number;
  inicializa?: boolean;
  concedidos?: { accessType: string; recordType: string }[];
  alPedir?: { accessType: string; recordType: string }[];
  muestras?: { fecha: Date; pasos: number }[];
  falla?: boolean;
}

// Health Connect en memoria: agrega las muestras como lo haría el celu.
function crearApiFalsa(opciones: Opciones = {}) {
  const { estadoSdk = SDK_DISPONIBLE, inicializa = true, alPedir = [PASOS], muestras = [], falla = false } = opciones;
  let concedidos = opciones.concedidos ?? [];
  const sumar = (desde: number, hasta: number) =>
    muestras.filter((m) => m.fecha.getTime() >= desde && m.fecha.getTime() < hasta).reduce((t, m) => t + m.pasos, 0);

  const api = {
    getSdkStatus: jest.fn(async () => estadoSdk),
    initialize: jest.fn(async () => inicializa),
    getGrantedPermissions: jest.fn(async () => concedidos),
    requestPermission: jest.fn(async () => {
      concedidos = alPedir;
      return alPedir;
    }),
    aggregateRecord: jest.fn(async ({ timeRangeFilter }) => {
      if (falla) throw new Error('falló la lectura');
      return { COUNT_TOTAL: sumar(Date.parse(timeRangeFilter.startTime), Date.parse(timeRangeFilter.endTime)) };
    }),
    // Como Health Connect, devuelve sólo los intervalos que tienen datos.
    aggregateGroupByDuration: jest.fn(async ({ timeRangeFilter, timeRangeSlicer }) => {
      if (falla) throw new Error('falló la lectura');
      const largo = timeRangeSlicer.length * 60_000;
      const grupos = [];
      for (let t = Date.parse(timeRangeFilter.startTime); t < Date.parse(timeRangeFilter.endTime); t += largo) {
        const pasos = sumar(t, t + largo);
        if (pasos > 0) grupos.push({ result: { COUNT_TOTAL: pasos }, startTime: new Date(t).toISOString() });
      }
      return grupos;
    }),
    openHealthConnectSettings: jest.fn(),
  } satisfies ApiHealthConnect;
  return api;
}

function crearMarca(preguntado = false) {
  let valor = preguntado;
  const marca: MarcaPermiso = {
    yaPreguntamos: async () => valor,
    marcarPreguntado: async () => {
      valor = true;
    },
  };
  return marca;
}

test('SDK_DISPONIBLE coincide con la constante del paquete', () => {
  expect(SDK_DISPONIBLE).toBe(SdkAvailabilityStatus.SDK_AVAILABLE);
});

describe('disponible', () => {
  test('con Health Connect instalado e inicializado', async () => {
    const api = crearApiFalsa();
    expect(await crearFuenteHealthConnect(api, crearMarca()).disponible()).toBe(true);
  });

  test('sin Health Connect o desactualizado no está disponible y no inicializa', async () => {
    for (const estadoSdk of [SdkAvailabilityStatus.SDK_UNAVAILABLE, SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED]) {
      const api = crearApiFalsa({ estadoSdk });
      expect(await crearFuenteHealthConnect(api, crearMarca()).disponible()).toBe(false);
      expect(api.initialize).not.toHaveBeenCalled();
    }
  });

  test('si initialize falla no está disponible y se reintenta la próxima vez', async () => {
    const api = crearApiFalsa({ inicializa: false });
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    expect(await fuente.disponible()).toBe(false);
    await fuente.disponible();
    expect(api.initialize).toHaveBeenCalledTimes(2);
  });

  test('si getSdkStatus tira error no está disponible', async () => {
    const api = crearApiFalsa();
    api.getSdkStatus.mockRejectedValueOnce(new Error('sin módulo'));
    expect(await crearFuenteHealthConnect(api, crearMarca()).disponible()).toBe(false);
  });

  test('inicializa una sola vez', async () => {
    const api = crearApiFalsa();
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    await fuente.disponible();
    await fuente.permiso();
    await fuente.pasosEntre(new Date(2026, 10, 25), new Date(2026, 10, 25, 12));
    expect(api.initialize).toHaveBeenCalledTimes(1);
  });
});

describe('permiso', () => {
  test('concedido si tiene el permiso de leer pasos', async () => {
    const api = crearApiFalsa({ concedidos: [PASOS] });
    expect(await crearFuenteHealthConnect(api, crearMarca()).permiso()).toBe('concedido');
  });

  test('otro permiso no alcanza', async () => {
    const api = crearApiFalsa({ concedidos: [{ accessType: 'write', recordType: 'Steps' }] });
    expect(await crearFuenteHealthConnect(api, crearMarca()).permiso()).toBe('sin-preguntar');
  });

  test('sin permiso: sin preguntar o denegado según la marca', async () => {
    expect(await crearFuenteHealthConnect(crearApiFalsa(), crearMarca(false)).permiso()).toBe('sin-preguntar');
    expect(await crearFuenteHealthConnect(crearApiFalsa(), crearMarca(true)).permiso()).toBe('denegado');
  });

  test('si Health Connect falla, denegado', async () => {
    const api = crearApiFalsa();
    api.getGrantedPermissions.mockRejectedValueOnce(new Error('falló'));
    expect(await crearFuenteHealthConnect(api, crearMarca()).permiso()).toBe('denegado');
  });
});

describe('pedirPermiso', () => {
  test('pide sólo leer pasos y queda concedido', async () => {
    const api = crearApiFalsa();
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    expect(await fuente.pedirPermiso()).toBe('concedido');
    expect(api.requestPermission).toHaveBeenCalledWith([PASOS]);
    expect(await fuente.permiso()).toBe('concedido');
  });

  test('si lo niega queda denegado, también al volver a leerlo', async () => {
    const api = crearApiFalsa({ alPedir: [] });
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    expect(await fuente.pedirPermiso()).toBe('denegado');
    expect(await fuente.permiso()).toBe('denegado');
  });

  test('si el diálogo falla queda denegado, con la marca ya guardada', async () => {
    const api = crearApiFalsa();
    api.requestPermission.mockRejectedValueOnce(new Error('falló'));
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    expect(await fuente.pedirPermiso()).toBe('denegado');
    expect(await fuente.permiso()).toBe('denegado');
  });

  test('sin Health Connect no muestra el diálogo', async () => {
    const api = crearApiFalsa({ estadoSdk: SdkAvailabilityStatus.SDK_UNAVAILABLE });
    expect(await crearFuenteHealthConnect(api, crearMarca()).pedirPermiso()).toBe('denegado');
    expect(api.requestPermission).not.toHaveBeenCalled();
  });
});

describe('pasosEntre', () => {
  const muestras = [
    { fecha: new Date(2026, 10, 25, 9), pasos: 1000 },
    { fecha: new Date(2026, 10, 25, 12), pasos: 500 },
  ];

  test('suma los pasos del rango con aggregateRecord', async () => {
    const api = crearApiFalsa({ muestras });
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    expect(await fuente.pasosEntre(new Date(2026, 10, 25, 8), new Date(2026, 10, 25, 10))).toBe(1000);
    expect(api.aggregateRecord).toHaveBeenCalledWith({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime: new Date(2026, 10, 25, 8).toISOString(),
        endTime: new Date(2026, 10, 25, 10).toISOString(),
      },
    });
  });

  test('un rango vacío da 0 sin consultar', async () => {
    const api = crearApiFalsa({ muestras });
    const momento = new Date(2026, 10, 25, 9);
    expect(await crearFuenteHealthConnect(api, crearMarca()).pasosEntre(momento, momento)).toBe(0);
    expect(api.aggregateRecord).not.toHaveBeenCalled();
  });

  test('un total inválido cuenta como 0', async () => {
    const api = crearApiFalsa();
    api.aggregateRecord.mockResolvedValueOnce({ COUNT_TOTAL: Number.NaN });
    expect(await crearFuenteHealthConnect(api, crearMarca()).pasosEntre(new Date(2026, 10, 25), new Date(2026, 10, 26))).toBe(0);
  });

  test('si Health Connect falla o no está, tira error (leerPasos lo convierte en null)', async () => {
    const desde = new Date(2026, 10, 25);
    const hasta = new Date(2026, 10, 26);
    await expect(crearFuenteHealthConnect(crearApiFalsa({ falla: true }), crearMarca()).pasosEntre(desde, hasta)).rejects.toThrow();
    const sinApp = crearApiFalsa({ estadoSdk: SdkAvailabilityStatus.SDK_UNAVAILABLE });
    await expect(crearFuenteHealthConnect(sinApp, crearMarca()).pasosEntre(desde, hasta)).rejects.toThrow();
  });
});

describe('pasosPorIntervalos', () => {
  test('un valor por intervalo, con 0 en los que Health Connect no devuelve', async () => {
    const api = crearApiFalsa({
      muestras: [
        { fecha: new Date(2026, 10, 25, 9, 2), pasos: 1200 },
        { fecha: new Date(2026, 10, 25, 9, 25), pasos: 300 },
      ],
    });
    const fuente = crearFuenteHealthConnect(api, crearMarca());
    const pasos = await fuente.pasosPorIntervalos!(new Date(2026, 10, 25, 9), new Date(2026, 10, 25, 10), 10);
    expect(pasos).toEqual([1200, 0, 300, 0, 0, 0]);
    expect(api.aggregateGroupByDuration).toHaveBeenCalledTimes(1);
    expect(api.aggregateGroupByDuration.mock.calls[0][0].timeRangeSlicer).toEqual({ duration: 'MINUTES', length: 10 });
  });

  test('el último intervalo puede quedar incompleto', async () => {
    const api = crearApiFalsa();
    const pasos = await crearFuenteHealthConnect(api, crearMarca()).pasosPorIntervalos!(
      new Date(2026, 10, 25, 9),
      new Date(2026, 10, 25, 9, 25),
      10,
    );
    expect(pasos).toEqual([0, 0, 0]);
  });

  test('ignora grupos fuera del rango y totales inválidos', async () => {
    const api = crearApiFalsa();
    api.aggregateGroupByDuration.mockResolvedValueOnce([
      { result: { COUNT_TOTAL: 500 }, startTime: new Date(2026, 10, 25, 8, 50).toISOString() },
      { result: { COUNT_TOTAL: Number.NaN }, startTime: new Date(2026, 10, 25, 9).toISOString() },
      { result: { COUNT_TOTAL: 700 }, startTime: new Date(2026, 10, 25, 9, 10).toISOString() },
    ]);
    const pasos = await crearFuenteHealthConnect(api, crearMarca()).pasosPorIntervalos!(
      new Date(2026, 10, 25, 9),
      new Date(2026, 10, 25, 9, 20),
      10,
    );
    expect(pasos).toEqual([0, 700]);
  });

  test('un rango vacío no consulta', async () => {
    const api = crearApiFalsa();
    const momento = new Date(2026, 10, 25, 9);
    expect(await crearFuenteHealthConnect(api, crearMarca()).pasosPorIntervalos!(momento, momento, 10)).toEqual([]);
    expect(api.aggregateGroupByDuration).not.toHaveBeenCalled();
  });
});

describe('abrirAjustes', () => {
  test('abre los ajustes de Health Connect', () => {
    const api = crearApiFalsa();
    crearFuenteHealthConnect(api, crearMarca()).abrirAjustes!();
    expect(api.openHealthConnectSettings).toHaveBeenCalledTimes(1);
  });

  test('si no se puede abrir, no rompe', () => {
    const api = crearApiFalsa();
    api.openHealthConnectSettings.mockImplementationOnce(() => {
      throw new Error('sin Health Connect');
    });
    expect(() => crearFuenteHealthConnect(api, crearMarca()).abrirAjustes!()).not.toThrow();
  });
});
