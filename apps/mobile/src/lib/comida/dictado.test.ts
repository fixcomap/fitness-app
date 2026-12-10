import {
  avisoDictado,
  crearDictado,
  moduloDictado,
  NO_TE_ESCUCHE,
  opcionesDictado,
  puedeDictar,
  reintentarSinDispositivo,
  SILENCIO_MS,
  soportaContinuo,
  sumarTramo,
  unirDictado,
  type EventoDictado,
  type Reconocedor,
} from './dictado';
import { LARGO_DICHO } from './vozIa';

type Oyente = (evento: never) => void;

// Un reconocedor falso: guarda los oyentes y deja disparar los eventos a mano.
function falso({ permiso = true, enDispositivo = true, disponible = true, preguntarDeNuevo = true } = {}) {
  const oyentes = new Map<string, Set<Oyente>>();
  const rec = {
    isRecognitionAvailable: jest.fn(() => disponible),
    supportsOnDeviceRecognition: jest.fn(() => enDispositivo),
    getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: preguntarDeNuevo })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: permiso, canAskAgain: preguntarDeNuevo })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    addListener: jest.fn((nombre: string, oyente: Oyente) => {
      if (!oyentes.has(nombre)) oyentes.set(nombre, new Set());
      oyentes.get(nombre)!.add(oyente);
      return { remove: () => oyentes.get(nombre)!.delete(oyente) };
    }),
  };
  const disparar = (nombre: string, evento: unknown = {}) => {
    for (const o of oyentes.get(nombre) ?? []) (o as (e: unknown) => void)(evento);
  };
  const decir = (texto: string, isFinal = false) => disparar('result', { isFinal, results: [{ transcript: texto }] });
  return { rec, reconocedor: rec as unknown as Reconocedor, disparar, decir, oyentes };
}

function armar(opciones?: Parameters<typeof falso>[0], continuo = false) {
  const f = falso(opciones);
  const eventos: EventoDictado[] = [];
  const dictado = crearDictado(f.reconocedor, (e) => eventos.push(e), { continuo });
  return { ...f, eventos, dictado };
}

test('moduloDictado: sin el módulo nativo (Expo Go) es null y no explota', () => {
  expect(
    moduloDictado(() => {
      throw new Error("Cannot find native module 'ExpoSpeechRecognition'");
    }),
  ).toBeNull();
});

test('opcionesDictado: español de Argentina, texto mientras se habla, para con un silencio', () => {
  expect(opcionesDictado(true)).toMatchObject({
    lang: 'es-AR',
    interimResults: true,
    continuous: false,
    requiresOnDeviceRecognition: true,
  });
  expect(opcionesDictado(false).requiresOnDeviceRecognition).toBe(false);
});

test('unirDictado: suma lo dicho a lo que ya estaba, con un espacio y sin pasar el máximo', () => {
  expect(unirDictado('', ' dos empanadas ')).toBe('dos empanadas');
  expect(unirDictado('una manzana ', 'y un café')).toBe('una manzana y un café');
  expect(unirDictado('una manzana', '')).toBe('una manzana');
  expect(unirDictado('a'.repeat(LARGO_DICHO), 'y más')).toHaveLength(LARGO_DICHO);
});

test('puedeDictar: sin módulo, sin reconocedor o con el permiso negado para siempre, no hay botón', async () => {
  expect(await puedeDictar(null)).toBe(false);
  expect(await puedeDictar(falso({ disponible: false }).reconocedor)).toBe(false);
  expect(await puedeDictar(falso({ preguntarDeNuevo: false }).reconocedor)).toBe(false);
  expect(await puedeDictar(falso().reconocedor)).toBe(true); // todavía no se preguntó
});

test('avisoDictado y reintentarSinDispositivo', () => {
  expect(avisoDictado('aborted')).toBeNull();
  expect(avisoDictado('no-speech')).toBe(NO_TE_ESCUCHE);
  expect(avisoDictado('network')).toMatch(/conexión/);
  expect(reintentarSinDispositivo('language-not-supported')).toBe(true);
  expect(reintentarSinDispositivo('no-speech')).toBe(false);
  expect(reintentarSinDispositivo('aborted')).toBe(false);
});

test('dictar: el texto va apareciendo sobre lo que ya había y, con el silencio, termina', async () => {
  const { rec, eventos, dictado, decir, disparar } = armar();
  await dictado.iniciar('una manzana');
  expect(rec.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'es-AR', requiresOnDeviceRecognition: true }));
  expect(dictado.activo()).toBe(true);
  decir('dos');
  decir('dos empanadas', true);
  disparar('end');
  expect(eventos).toEqual([
    { tipo: 'escuchando' },
    { tipo: 'texto', texto: 'una manzana dos' },
    { tipo: 'texto', texto: 'una manzana dos empanadas' },
    { tipo: 'fin', aviso: null },
  ]);
  expect(dictado.activo()).toBe(false);
});

test('dictar: tocar de nuevo lo para y se queda con lo dicho', async () => {
  const { rec, eventos, dictado, decir, disparar } = armar();
  await dictado.iniciar('');
  decir('un café con leche');
  dictado.detener();
  expect(rec.stop).toHaveBeenCalled();
  decir('un café con leche', true);
  disparar('end');
  expect(eventos.at(-2)).toEqual({ tipo: 'texto', texto: 'un café con leche' });
  expect(eventos.at(-1)).toEqual({ tipo: 'fin', aviso: null });
});

test('dictar: si el permiso se niega, avisa para sacar el botón y no arranca', async () => {
  const { rec, eventos, dictado } = armar({ permiso: false });
  await dictado.iniciar('');
  expect(rec.start).not.toHaveBeenCalled();
  expect(eventos).toEqual([{ tipo: 'sin-dictado' }]);
});

test('dictar: si en el dispositivo falla (sin el idioma), reintenta una vez con el reconocimiento del celu', async () => {
  const { rec, eventos, dictado, decir, disparar } = armar();
  await dictado.iniciar('');
  disparar('error', { error: 'language-not-supported', message: '' });
  disparar('end');
  expect(rec.start).toHaveBeenCalledTimes(2);
  expect(rec.start).toHaveBeenLastCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: false }));
  expect(dictado.activo()).toBe(true);
  decir('una milanesa', true);
  disparar('end');
  expect(eventos).toEqual([
    { tipo: 'escuchando' },
    { tipo: 'texto', texto: 'una milanesa' },
    { tipo: 'fin', aviso: null },
  ]);
});

test('dictar: si tampoco anda sin el dispositivo, saca el botón', async () => {
  const { rec, eventos, dictado, disparar } = armar({ enDispositivo: false });
  await dictado.iniciar('');
  disparar('error', { error: 'language-not-supported', message: '' });
  disparar('end');
  expect(rec.start).toHaveBeenCalledTimes(1);
  expect(eventos.at(-1)).toEqual({ tipo: 'sin-dictado' });
});

test('dictar: sin hablar, avisa que no escuchó (sin reintentar)', async () => {
  const { rec, eventos, dictado, disparar } = armar();
  await dictado.iniciar('');
  disparar('error', { error: 'no-speech', message: '' });
  disparar('end');
  expect(rec.start).toHaveBeenCalledTimes(1);
  expect(eventos.at(-1)).toEqual({ tipo: 'fin', aviso: NO_TE_ESCUCHE });
});

test('cancelar (escribir a mano o salir): corta y descarta lo que llegue después', async () => {
  const { rec, eventos, dictado, decir, disparar } = armar();
  await dictado.iniciar('');
  decir('dos');
  dictado.cancelar();
  expect(rec.abort).toHaveBeenCalled();
  decir('dos empanadas', true);
  disparar('error', { error: 'aborted', message: '' });
  disparar('end');
  expect(eventos).toEqual([{ tipo: 'escuchando' }, { tipo: 'texto', texto: 'dos' }, { tipo: 'fin', aviso: null }]);
});

test('destruir: corta si estaba escuchando y saca los oyentes', async () => {
  const { rec, dictado, oyentes } = armar();
  await dictado.iniciar('');
  dictado.destruir();
  expect(rec.abort).toHaveBeenCalled();
  expect([...oyentes.values()].every((s) => s.size === 0)).toBe(true);
});

describe('modo continuo y pausas', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('soportaContinuo: iPhone y Android 13 o más; Android 12 o menos, no', () => {
    expect(soportaContinuo('ios', '17.0')).toBe(true);
    expect(soportaContinuo('android', 33)).toBe(true);
    expect(soportaContinuo('android', 34)).toBe(true);
    expect(soportaContinuo('android', 32)).toBe(false);
    expect(soportaContinuo('web', 0)).toBe(false);
  });

  test('sumarTramo: suma el tramo nuevo, o lo reemplaza si ya trae todo lo dicho', () => {
    expect(sumarTramo('', ' dos empanadas ')).toBe('dos empanadas');
    expect(sumarTramo('dos empanadas', 'y una coca')).toBe('dos empanadas y una coca');
    expect(sumarTramo('dos empanadas', 'Dos empanadas y una coca')).toBe('Dos empanadas y una coca');
    expect(sumarTramo('dos empanadas', '')).toBe('dos empanadas');
  });

  test('con modo continuo, pide continuous y no corta en una pausa: junta los tramos hasta tocar el botón', async () => {
    const { rec, eventos, dictado, decir, disparar } = armar(undefined, true);
    await dictado.iniciar('');
    expect(rec.start).toHaveBeenCalledWith(expect.objectContaining({ continuous: true }));
    decir('dos empanadas', true);
    jest.advanceTimersByTime(5000); // una pausa para pensar
    expect(rec.stop).not.toHaveBeenCalled();
    decir('y una');
    decir('y una coca', true);
    dictado.detener();
    expect(rec.stop).toHaveBeenCalledTimes(1);
    disparar('end');
    expect(eventos.filter((e) => e.tipo === 'texto').at(-1)).toEqual({
      tipo: 'texto',
      texto: 'dos empanadas y una coca',
    });
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', aviso: null });
  });

  test('si no se oye nada durante 8 segundos, para solo; cada cosa que se oye vuelve a contar', async () => {
    const { rec, dictado, decir } = armar(undefined, true);
    await dictado.iniciar('');
    jest.advanceTimersByTime(SILENCIO_MS - 1000);
    decir('una milanesa');
    jest.advanceTimersByTime(SILENCIO_MS - 1000);
    expect(rec.stop).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(rec.stop).toHaveBeenCalledTimes(1);
  });

  test('al terminar o cancelar, el contador de silencio no dispara después', async () => {
    const { rec, dictado, disparar } = armar(undefined, true);
    await dictado.iniciar('');
    disparar('end');
    dictado.cancelar();
    jest.advanceTimersByTime(SILENCIO_MS * 2);
    expect(rec.stop).not.toHaveBeenCalled();
  });

  test('sin modo continuo: al tocar de nuevo, lo nuevo se suma a lo que ya había', async () => {
    const { rec, eventos, dictado, decir, disparar } = armar(undefined, false);
    await dictado.iniciar('');
    expect(rec.start).toHaveBeenCalledWith(expect.objectContaining({ continuous: false }));
    decir('dos empanadas', true);
    disparar('end');
    const primero = eventos.filter((e) => e.tipo === 'texto').at(-1);
    expect(primero).toEqual({ tipo: 'texto', texto: 'dos empanadas' });
    await dictado.iniciar('dos empanadas');
    decir('y una coca', true);
    disparar('end');
    expect(eventos.filter((e) => e.tipo === 'texto').at(-1)).toEqual({ tipo: 'texto', texto: 'dos empanadas y una coca' });
  });
});
