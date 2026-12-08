import { ErrorApi } from '../api';
import { crearClienteCuenta, leerMetodos } from './apiCuenta';
import { mensajeErrorGoogle } from './entrar';
import { MENSAJES_GOOGLE, googleDisponible, pedirTokenGoogle } from './google';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const WEB = '123456789012-abcdefghijklmnop.apps.googleusercontent.com';
const CUENTA = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'b'.repeat(43);

type Modulo = Parameters<typeof pedirTokenGoogle>[1];
const CODIGOS = { SIGN_IN_CANCELLED: 'cancelado', IN_PROGRESS: 'en-curso', PLAY_SERVICES_NOT_AVAILABLE: 'sin-play' };

// El módulo de Google de mentira: signIn hace lo que se le pida.
function moduloFalso(signIn: () => Promise<unknown>) {
  const llamadas: string[] = [];
  const modulo = {
    GoogleSignin: {
      configure: (o: { webClientId: string }) => llamadas.push(`configure:${o.webClientId}`),
      hasPlayServices: async () => true,
      signIn: async () => (llamadas.push('signIn'), signIn()),
      signOut: async () => void llamadas.push('signOut'),
    },
    statusCodes: CODIGOS,
    isErrorWithCode: (e: unknown) => typeof e === 'object' && e !== null && 'code' in e,
  } as unknown as Modulo;
  return { modulo, llamadas };
}

describe('pedirTokenGoogle', () => {
  test('con la cuenta elegida: el ID token, pedido con el client ID web, y cierra la sesión de Google', async () => {
    const { modulo, llamadas } = moduloFalso(async () => ({ type: 'success', data: { idToken: 'jwt' } }));
    expect(await pedirTokenGoogle(WEB, modulo)).toEqual({ tipo: 'token', idToken: 'jwt' });
    expect(llamadas).toEqual([`configure:${WEB}`, 'signIn', 'signOut']);
  });

  test('si cancela o ya hay uno en curso: cancelado, sin error', async () => {
    expect(await pedirTokenGoogle(WEB, moduloFalso(async () => ({ type: 'cancelled', data: null })).modulo)).toEqual({ tipo: 'cancelado' });
    for (const code of [CODIGOS.SIGN_IN_CANCELLED, CODIGOS.IN_PROGRESS]) {
      const { modulo } = moduloFalso(async () => Promise.reject({ code }));
      expect(await pedirTokenGoogle(WEB, modulo)).toEqual({ tipo: 'cancelado' });
    }
  });

  test('sin Google Play Services, sin token o con otro error', async () => {
    const sinPlay = moduloFalso(async () => Promise.reject({ code: CODIGOS.PLAY_SERVICES_NOT_AVAILABLE }));
    expect(await pedirTokenGoogle(WEB, sinPlay.modulo)).toEqual({ tipo: 'sin-servicios' });
    const sinToken = moduloFalso(async () => ({ type: 'success', data: { idToken: null } }));
    expect(await pedirTokenGoogle(WEB, sinToken.modulo)).toEqual({ tipo: 'error' });
    const raro = moduloFalso(async () => Promise.reject(new Error('DEVELOPER_ERROR')));
    expect(await pedirTokenGoogle(WEB, raro.modulo)).toEqual({ tipo: 'error' });
    expect(MENSAJES_GOOGLE.sinServicios).toMatch(/Google Play Services/);
  });
});

describe('googleDisponible: solo Android, con Google en la API y el módulo en el build', () => {
  const metodos = { email: true, google: { clienteWeb: WEB } };
  const { modulo } = moduloFalso(async () => ({ type: 'cancelled', data: null }));

  test('con todo: el módulo', () => {
    expect(googleDisponible('android', metodos, () => modulo)).toBe(modulo);
  });

  test('sin el módulo en el build (Expo Go, dev build viejo): null', () => {
    expect(googleDisponible('android', metodos, () => null)).toBeNull();
  });

  test('en iOS, sin Google en la API (GOOGLE_CLIENT_IDS vacío) o sin respuesta: null, y ni intenta cargarlo', () => {
    const cargar = jest.fn(() => modulo);
    expect(googleDisponible('ios', metodos, cargar)).toBeNull();
    expect(googleDisponible('android', { email: true, google: null }, cargar)).toBeNull();
    expect(googleDisponible('android', null, cargar)).toBeNull(); // la API no respondió
    expect(cargar).not.toHaveBeenCalled();
  });
});

describe('moduloGoogle', () => {
  // Cada test con el módulo recién cargado: moduloGoogle recuerda el resultado.
  const nuevo = () => {
    let fn!: typeof import('./google').moduloGoogle;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fn = (require('./google') as typeof import('./google')).moduloGoogle;
    });
    return fn;
  };
  const { modulo } = moduloFalso(async () => ({ type: 'cancelled', data: null }));

  test('sin el módulo nativo (Expo Go): null, sin requerir el paquete', () => {
    const cargar = jest.fn(() => modulo);
    expect(nuevo()(cargar, () => false)).toBeNull();
    expect(cargar).not.toHaveBeenCalled();
  });

  test('si el paquete tira al cargarse: null (y no rompe)', () => {
    const tira = () => {
      throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found");
    };
    expect(nuevo()(tira, () => true)).toBeNull();
  });

  test('con el módulo nativo: lo carga una sola vez', () => {
    const moduloGoogle = nuevo();
    const cargar = jest.fn(() => modulo);
    expect(moduloGoogle(cargar, () => true)).toBe(modulo);
    expect(moduloGoogle(cargar, () => true)).toBe(modulo);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  test('por defecto pregunta por RNGoogleSignin con TurboModuleRegistry.get (sin getEnforcing)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require('react-native') as typeof import('react-native');
    const get = jest.spyOn(rn.TurboModuleRegistry, 'get').mockReturnValue(null);
    const cargar = jest.fn(() => modulo);
    expect(nuevo()(cargar)).toBeNull();
    expect(get).toHaveBeenCalledWith('RNGoogleSignin');
    expect(cargar).not.toHaveBeenCalled();
    get.mockRestore();
  });
});

describe('cliente: /auth/metodos y /auth/google', () => {
  function fetchFalso(status: number, cuerpo: unknown) {
    const pedidos: { url: string; init: RequestInit }[] = [];
    const falso = (async (url: string, init: RequestInit) => {
      pedidos.push({ url, init });
      return { ok: status >= 200 && status < 300, status, json: async () => cuerpo } as Response;
    }) as unknown as typeof fetch;
    return { falso, pedidos };
  }
  const cliente = (f: typeof fetch) =>
    crearClienteCuenta({ url: 'http://api', fetch: f, dispositivo: async () => 'd', sesion: async () => null });

  test('leerMetodos', () => {
    expect(leerMetodos({ email: true, google: { clienteWeb: WEB } })).toEqual({ email: true, google: { clienteWeb: WEB } });
    expect(leerMetodos({ email: false, google: null })).toEqual({ email: false, google: null });
    expect(leerMetodos({ email: true, google: { clienteWeb: '' } })).toBeNull();
    expect(leerMetodos({ google: null })).toBeNull();
  });

  test('metodos: GET /auth/metodos', async () => {
    const { falso, pedidos } = fetchFalso(200, { email: true, google: { clienteWeb: WEB } });
    expect(await cliente(falso).metodos()).toEqual({ email: true, google: { clienteWeb: WEB } });
    expect(pedidos[0].url).toBe('http://api/auth/metodos');
  });

  test('entrarConGoogle: POST /auth/google con el token y el nombre del celu', async () => {
    const respuesta = { sesion: TOKEN, vence: '2027-03-07T12:00:00.000Z', cuenta: { id: CUENTA, email: 'ana@gmail.com', nueva: false } };
    const { falso, pedidos } = fetchFalso(200, respuesta);
    const entrada = await cliente(falso).entrarConGoogle('jwt', 'Android');
    expect(entrada.nueva).toBe(false);
    expect(entrada.sesion.cuenta).toEqual({ id: CUENTA, email: 'ana@gmail.com' });
    expect(pedidos[0].url).toBe('http://api/auth/google');
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual({ idToken: 'jwt', nombreCelu: 'Android' });
  });
});

test('mensajeErrorGoogle: el de la API si trae motivo; si no, los de siempre', () => {
  const invalido = new ErrorApi('sesion', 'No pudimos verificar tu cuenta de Google. Probá de nuevo.', 401, 'token');
  expect(mensajeErrorGoogle(invalido)).toBe('No pudimos verificar tu cuenta de Google. Probá de nuevo.');
  expect(mensajeErrorGoogle(new ErrorApi('red', 'x'))).toMatch(/conexión/);
  expect(mensajeErrorGoogle(new Error('x'))).toBe('Algo falló. Probá de nuevo.');
});
