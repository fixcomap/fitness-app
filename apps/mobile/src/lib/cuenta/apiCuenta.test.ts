import { ErrorApi, errorDeRespuesta } from '../api';
import { crearClienteCuenta, leerDatosCuenta, leerEntrada } from './apiCuenta';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const ID = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';
const URL = 'http://192.168.0.10:3000';
const TOKEN = 'b'.repeat(43);
const CUENTA = '11111111-1111-4111-8111-111111111111';
const ENTRADA = { sesion: TOKEN, vence: '2027-03-07T12:00:00.000Z', cuenta: { id: CUENTA, email: 'ana@mail.com', nueva: true } };

function fetchFalso(status: number, cuerpo: unknown) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const falso = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    return { ok: status >= 200 && status < 300, status, json: async () => cuerpo } as Response;
  }) as unknown as typeof fetch;
  return { falso, pedidos };
}
const cliente = (f: typeof fetch, token: string | null = TOKEN) =>
  crearClienteCuenta({ url: URL, fetch: f, dispositivo: async () => ID, sesion: async () => token });
const headers = (init: RequestInit) => init.headers as Record<string, string>;

describe('errores de la cuenta', () => {
  test('401 es "sesión vencida"', () => {
    const e = errorDeRespuesta(401, { error: 'Tu sesión venció o no es válida. Volvé a entrar.' });
    expect([e.tipo, e.status]).toEqual(['sesion', 401]);
  });

  test('un 400 con motivo trae el mensaje de la API y el motivo', () => {
    const e = errorDeRespuesta(400, { error: 'El código no es correcto. Te quedan 4 intentos.', motivo: 'incorrecto', quedan: 4 });
    expect([e.tipo, e.message, e.motivo]).toEqual(['pedido', 'El código no es correcto. Te quedan 4 intentos.', 'incorrecto']);
  });

  test('el tope de mails (503, motivo mails) trae el mensaje y el motivo', () => {
    const e = errorDeRespuesta(503, { error: 'No pudimos mandarte el código ahora, probá en un rato.', motivo: 'mails' });
    expect([e.tipo, e.message, e.motivo]).toEqual(['no-disponible', 'No pudimos mandarte el código ahora, probá en un rato.', 'mails']);
  });
});

describe('leer las respuestas', () => {
  test('entrada: la sesión para guardar y si la cuenta es nueva', () => {
    expect(leerEntrada(ENTRADA)).toEqual({
      sesion: { token: TOKEN, vence: ENTRADA.vence, cuenta: { id: CUENTA, email: 'ana@mail.com' } },
      nueva: true,
    });
    expect(leerEntrada({ ...ENTRADA, sesion: 'x' })).toBeNull();
    expect(leerEntrada({ ...ENTRADA, cuenta: null })).toBeNull();
    expect(leerEntrada(null)).toBeNull();
  });

  test('datos de la cuenta', () => {
    const datos = { id: CUENTA, email: 'ana@mail.com', creada: '2026-12-07T12:00:00Z', metodos: ['email'], sesiones: 2 };
    expect(leerDatosCuenta(datos)).toEqual(datos);
    expect(leerDatosCuenta({ ...datos, sesiones: -1 })).toBeNull();
    expect(leerDatosCuenta({ ...datos, metodos: [1] })).toBeNull();
  });
});

describe('cliente de la cuenta', () => {
  test('pedir el código: POST con el email, sin token', async () => {
    const { falso, pedidos } = fetchFalso(204, null);
    await cliente(falso).pedirCodigo('ana@mail.com');
    const [{ url, init }] = pedidos;
    expect([url, init.method, init.body]).toEqual([`${URL}/auth/email/codigo`, 'POST', JSON.stringify({ email: 'ana@mail.com' })]);
    expect(headers(init).Authorization).toBeUndefined();
    expect(headers(init)['X-Dispositivo']).toBe(ID);
  });

  test('entrar: manda email, código y nombre del celu; devuelve la sesión', async () => {
    const { falso, pedidos } = fetchFalso(200, ENTRADA);
    const r = await cliente(falso).entrar('ana@mail.com', '123456', 'iPhone');
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual({ email: 'ana@mail.com', codigo: '123456', nombreCelu: 'iPhone' });
    expect(r.sesion.token).toBe(TOKEN);
  });

  test('entrar: una respuesta rara es un error, no una sesión a medias', async () => {
    const { falso } = fetchFalso(200, { sesion: TOKEN });
    await expect(cliente(falso).entrar('ana@mail.com', '123456', null)).rejects.toMatchObject({ tipo: 'respuesta' });
  });

  test('las rutas con sesión llevan el token', async () => {
    const { falso, pedidos } = fetchFalso(204, null);
    const c = cliente(falso);
    await c.cerrarSesion();
    await c.borrarCuenta();
    expect(pedidos.map((p) => [p.init.method, p.url, headers(p.init).Authorization])).toEqual([
      ['DELETE', `${URL}/auth/sesion`, `Bearer ${TOKEN}`],
      ['DELETE', `${URL}/cuenta`, `Bearer ${TOKEN}`],
    ]);
  });

  test('sin sesión guardada, las rutas con sesión no se piden', async () => {
    const { falso, pedidos } = fetchFalso(204, null);
    await expect(cliente(falso, null).borrarCuenta()).rejects.toMatchObject({ tipo: 'sesion' });
    expect(pedidos).toHaveLength(0);
  });

  test('ver la cuenta y cerrar sesión en todos', async () => {
    const datos = { id: CUENTA, email: 'ana@mail.com', creada: '2026-12-07T12:00:00Z', metodos: ['email'], sesiones: 2 };
    expect(await cliente(fetchFalso(200, datos).falso).verCuenta()).toEqual(datos);
    expect(await cliente(fetchFalso(200, { cerradas: 3 }).falso).cerrarSesionEnTodos()).toBe(3);
  });

  test('401 de la API: error de sesión', async () => {
    const { falso } = fetchFalso(401, { error: 'Tu sesión venció o no es válida. Volvé a entrar.' });
    const e = await cliente(falso).verCuenta().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect((e as ErrorApi).tipo).toBe('sesion');
  });
});
