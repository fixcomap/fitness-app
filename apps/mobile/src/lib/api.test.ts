import ejemplo from './coach/__fixtures__/respuesta-coach.json';
import pedido from './coach/__fixtures__/pedido-coach.json';
import type { PedidoCoach } from './coach/contexto';
import { randomUUID } from 'expo-crypto';

import { crearClienteApi, ErrorApi, errorDeRespuesta, esIdDispositivo, nuevoIdDispositivo, urlDe } from './api';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
const randomUUIDFalso = randomUUID as jest.MockedFunction<typeof randomUUID>;

const ID = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';
const URL = 'http://192.168.0.10:3000';

// Un fetch falso que responde lo que se le pase y guarda lo que le pidieron.
function fetchFalso(status: number, cuerpo: unknown) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const falso = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (cuerpo === undefined) throw new SyntaxError('no es JSON');
        return cuerpo;
      },
    } as Response;
  }) as unknown as typeof fetch;
  return { falso, pedidos };
}
const cliente = (f: typeof fetch, url = URL, esperaMs?: number) => crearClienteApi({ url, fetch: f, dispositivo: async () => ID, esperaMs });
const coach = (f: typeof fetch, url?: string) => cliente(f, url).coach(pedido as PedidoCoach);
const errorDe = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('no falló');
};

test('urlDe: une la base con la ruta, sin barras de más; sin http(s) no hay URL', () => {
  expect(urlDe('http://192.168.0.10:3000/', '/coach')).toBe('http://192.168.0.10:3000/coach');
  expect(urlDe(' https://api.ejemplo.com ', 'coach')).toBe('https://api.ejemplo.com/coach');
  expect(urlDe('', '/coach')).toBeNull();
  expect(urlDe('192.168.0.10:3000', '/coach')).toBeNull();
});

describe('errorDeRespuesta', () => {
  test('cada status con su tipo', () => {
    expect([429, 503, 500, 502, 400, 413].map((s) => errorDeRespuesta(s, null).tipo)).toEqual([
      'limite',
      'no-disponible',
      'servidor',
      'servidor',
      'pedido',
      'pedido',
    ]);
  });

  test('usa el mensaje de la API solo cuando está escrito para el usuario', () => {
    const limite = { error: 'Llegaste al límite de 30 mensajes por hoy. Mañana tenés 30 mensajes de nuevo.' };
    expect(errorDeRespuesta(429, limite).message).toBe(limite.error);
    expect(errorDeRespuesta(422, { error: 'No puedo ayudarte con eso.' }).message).toBe('No puedo ayudarte con eso.');
    // Un 400 trae detalles técnicos ("contexto.hoy: …"): no se muestran.
    expect(errorDeRespuesta(400, { error: 'Pedido inválido', detalles: ['contexto.hoy'] }).message).toBe('No pudimos mandar el mensaje.');
    expect(errorDeRespuesta(429, 'hola').message).toBe('Llegaste al límite por ahora. Probá más tarde.');
    expect(errorDeRespuesta(503, null).status).toBe(503);
  });
});

describe('ID de dispositivo', () => {
  test('el id nuevo es el randomUUID() de expo-crypto', () => {
    randomUUIDFalso.mockReturnValueOnce(ID).mockReturnValueOnce('9b1d0c3a-7e2f-4a6b-b5c4-1d2e3f4a5b6c');
    expect(nuevoIdDispositivo()).toBe(ID);
    expect(nuevoIdDispositivo()).toBe('9b1d0c3a-7e2f-4a6b-b5c4-1d2e3f4a5b6c');
    expect(randomUUIDFalso).toHaveBeenCalledTimes(2);
  });

  test('esIdDispositivo descarta lo que no es un UUID v4', () => {
    expect(esIdDispositivo(ID)).toBe(true);
    expect(esIdDispositivo('hola')).toBe(false);
    expect(esIdDispositivo(null)).toBe(false);
    expect(esIdDispositivo(ID.toUpperCase())).toBe(false);
  });
});

describe('cliente', () => {
  test('POST /coach con JSON y X-Dispositivo; devuelve la respuesta leída', async () => {
    const { falso, pedidos } = fetchFalso(200, ejemplo.respuesta);
    const r = await coach(falso);
    expect(r.acciones).toHaveLength(7);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/coach');
    expect(pedidos[0].init.method).toBe('POST');
    expect(pedidos[0].init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Dispositivo': ID });
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual(pedido);
  });

  test('sin URL configurada no pide nada', async () => {
    const { falso, pedidos } = fetchFalso(200, ejemplo.respuesta);
    const e = await errorDe(coach(falso, ''));
    expect(e).toBeInstanceOf(ErrorApi);
    expect((e as ErrorApi).tipo).toBe('sin-url');
    expect(pedidos).toHaveLength(0);
  });

  test('los errores de la API, de red y de respuesta', async () => {
    const limite = { error: 'Llegaste al límite de 30 mensajes por hoy. Mañana tenés 30 mensajes de nuevo.' };
    expect(await errorDe(coach(fetchFalso(429, limite).falso))).toMatchObject({ tipo: 'limite', message: limite.error, status: 429 });
    expect(await errorDe(coach(fetchFalso(502, undefined).falso))).toMatchObject({ tipo: 'servidor', status: 502 });
    expect(await errorDe(coach(fetchFalso(200, { acciones: [] }).falso))).toMatchObject({ tipo: 'respuesta' });
    const sinRed = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await errorDe(coach(sinRed))).toMatchObject({ tipo: 'red' });
  });

  test('corta si tarda más de lo permitido', async () => {
    const lento = ((_url: string, init: RequestInit) =>
      new Promise((_resolver, rechazar) => {
        if (init.signal?.aborted) rechazar(new Error('abortado'));
        init.signal?.addEventListener('abort', () => rechazar(new Error('abortado')));
      })) as unknown as typeof fetch;
    const e = await errorDe(cliente(lento, URL, 10).coach(pedido as PedidoCoach));
    expect(e).toMatchObject({ tipo: 'tiempo' });
  });

  test('POST /comida/foto con el JPEG tal cual, la comida como pista y X-Dispositivo; devuelve los alimentos', async () => {
    const item = { nombre: 'Milanesa', gramos: 150, kcal: 357, proteinas: 41, carbos: 15, grasas: 14, confianza: 0.9 };
    const { falso, pedidos } = fetchFalso(200, { items: [item, { nombre: 'roto' }], total: {} });
    const foto = { tipo: 'blob-falso' } as unknown as Blob;
    expect(await cliente(falso).fotoComida(foto, 'almuerzo')).toEqual([item]);
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/comida/foto?comida=almuerzo');
    expect(pedidos[0].init.headers).toEqual({ 'Content-Type': 'image/jpeg', 'X-Dispositivo': ID });
    expect(pedidos[0].init.body).toBe(foto);
    // Sin comida, sin pista.
    const otro = fetchFalso(200, { items: [] });
    expect(await cliente(otro.falso).fotoComida(foto, null)).toEqual([]);
    expect(otro.pedidos[0].url).toBe('http://192.168.0.10:3000/comida/foto');
  });

  test('POST /comida/texto con lo dictado en JSON y la comida como pista; devuelve los alimentos', async () => {
    const item = { nombre: 'Empanada de carne', gramos: 160, kcal: 450, proteinas: 18, carbos: 40, grasas: 24, confianza: 0.7 };
    const { falso, pedidos } = fetchFalso(200, { items: [item], total: {} });
    expect(await cliente(falso).comidaDicha('dos empanadas', 'cena')).toEqual([item]);
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/comida/texto');
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual({ texto: 'dos empanadas', comida: 'cena' });
    const sinComida = fetchFalso(200, { items: [] });
    await cliente(sinComida.falso).comidaDicha('pan', null);
    expect(JSON.parse(sinComida.pedidos[0].init.body as string)).toEqual({ texto: 'pan' });
    expect(await errorDe(cliente(fetchFalso(200, {}).falso).comidaDicha('pan', null))).toMatchObject({ tipo: 'respuesta' });
  });

  test('POST /cuerpo/grasa con las dos fotos en JSON; devuelve el rango; el 422 trae el motivo de la API', async () => {
    const { falso, pedidos } = fetchFalso(200, { grasa: { desde: 15, hasta: 19 } });
    expect(await cliente(falso).grasaFoto({ frente: 'AAAA', costado: 'BBBB' })).toEqual({ desde: 15, hasta: 19 });
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/cuerpo/grasa');
    expect((pedidos[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual({ frente: 'AAAA', costado: 'BBBB' });
    const desnudez = { error: 'No podemos usar estas fotos. Sacalas con ropa de gimnasio, de playa o ropa interior.' };
    expect(await errorDe(cliente(fetchFalso(422, desnudez).falso).grasaFoto({ frente: 'A', costado: 'B' }))).toMatchObject({
      tipo: 'pedido',
      status: 422,
      message: desnudez.error,
    });
    // Desnudez con números: el 422 trae solo el mensaje para mostrar, nunca un rango.
    const conNumeros = { ...desnudez, estado: 'desnudez', grasa: { desde: 15, hasta: 19 } };
    const error = await errorDe(cliente(fetchFalso(422, conNumeros).falso).grasaFoto({ frente: 'A', costado: 'B' }));
    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).message).toBe(desnudez.error);
    expect((error as ErrorApi).message).not.toMatch(/\d/);
    // Y si llegara un 200 que marca desnudez con números, tampoco.
    const raro200 = fetchFalso(200, { estado: 'desnudez', grasa: { desde: 15, hasta: 19 } });
    expect(await errorDe(cliente(raro200.falso).grasaFoto({ frente: 'A', costado: 'B' }))).toMatchObject({ tipo: 'respuesta' });
    const rara = fetchFalso(200, { grasa: { desde: 30, hasta: 10 } });
    expect(await errorDe(cliente(rara.falso).grasaFoto({ frente: 'A', costado: 'B' }))).toMatchObject({ tipo: 'respuesta' });
    // El tope de intentos rechazados del mes: 429 con el mensaje de la API.
    const maximo = { error: 'Llegaste al máximo de intentos de este mes', limite: 6, quedanMes: 0 };
    expect(await errorDe(cliente(fetchFalso(429, maximo).falso).grasaFoto({ frente: 'A', costado: 'B' }))).toMatchObject({
      tipo: 'limite',
      message: maximo.error,
    });
  });

  test('foto: 429 con el mensaje de la API, 422 y una respuesta sin lista', async () => {
    const foto = {} as Blob;
    const limite = { error: 'Llegaste al límite de 10 fotos por hoy. Mañana tenés 10 fotos de nuevo.' };
    expect(await errorDe(cliente(fetchFalso(429, limite).falso).fotoComida(foto, null))).toMatchObject({
      tipo: 'limite',
      message: limite.error,
    });
    expect(await errorDe(cliente(fetchFalso(422, { error: 'x' }).falso).fotoComida(foto, null))).toMatchObject({
      tipo: 'pedido',
      status: 422,
    });
    expect(await errorDe(cliente(fetchFalso(200, { total: {} }).falso).fotoComida(foto, null))).toMatchObject({
      tipo: 'respuesta',
    });
  });

  test('si lo cancela quien pidió, no lo convierte en un error para mostrar', async () => {
    const lento = ((_url: string, init: RequestInit) =>
      new Promise((_resolver, rechazar) => {
        if (init.signal?.aborted) rechazar(new Error('abortado'));
        init.signal?.addEventListener('abort', () => rechazar(new Error('abortado')));
      })) as unknown as typeof fetch;
    const control = new AbortController();
    const p = cliente(lento).coach(pedido as PedidoCoach, control.signal);
    control.abort();
    const e = await errorDe(p);
    expect(e).not.toBeInstanceOf(ErrorApi);
  });

  test('las rutas de IA llevan X-Compras-Id; con el id de la cuenta, también su sesión', async () => {
    const anonimo = `$RCAnonymousID:${'a1'.repeat(16)}`;
    const conCompras = (f: typeof fetch, identidad: { id: string; token: string | null } | null) =>
      crearClienteApi({ url: URL, fetch: f, dispositivo: async () => ID, compras: async () => identidad });

    const sinCuenta = fetchFalso(200, ejemplo.respuesta);
    await conCompras(sinCuenta.falso, { id: anonimo, token: null }).coach(pedido as PedidoCoach);
    expect(sinCuenta.pedidos[0].init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Dispositivo': ID, 'X-Compras-Id': anonimo });

    const token = 'T'.repeat(43);
    const conCuenta = fetchFalso(200, { items: [] });
    await conCompras(conCuenta.falso, { id: ID, token }).comidaDicha('pan', null);
    expect(conCuenta.pedidos[0].init.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Dispositivo': ID,
      'X-Compras-Id': ID,
      Authorization: `Bearer ${token}`,
    });

    // Sin compras en el build: el pedido sale igual, sin el header (la API decide).
    const sinCompras = fetchFalso(200, ejemplo.respuesta);
    await conCompras(sinCompras.falso, null).coach(pedido as PedidoCoach);
    expect(sinCompras.pedidos[0].init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Dispositivo': ID });
  });

  test('borrar los datos y reportar no llevan la identidad de compras', async () => {
    const { falso, pedidos } = fetchFalso(204, undefined);
    const c = crearClienteApi({ url: URL, fetch: falso, dispositivo: async () => ID, compras: async () => ({ id: ID, token: 'x' }) });
    await c.borrarUsuario();
    expect(pedidos[0].init.headers).toEqual({ 'X-Dispositivo': ID });
  });

  test('DELETE /usuario sin cuerpo y con X-Dispositivo; 204 es que salió bien', async () => {
    const { falso, pedidos } = fetchFalso(204, undefined);
    await expect(cliente(falso).borrarUsuario()).resolves.toBeUndefined();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/usuario');
    expect(pedidos[0].init.method).toBe('DELETE');
    expect(pedidos[0].init.headers).toEqual({ 'X-Dispositivo': ID });
    expect(pedidos[0].init.body).toBeUndefined();
  });

  test('borrarUsuario: los errores de la API y de red se propagan', async () => {
    expect(await errorDe(cliente(fetchFalso(500, { error: 'Error interno' }).falso).borrarUsuario())).toMatchObject({
      tipo: 'servidor',
    });
    const sinRed = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await errorDe(cliente(sinRed).borrarUsuario())).toMatchObject({ tipo: 'red' });
    expect(await errorDe(cliente(fetchFalso(204, undefined).falso, '').borrarUsuario())).toMatchObject({ tipo: 'sin-url' });
  });

  test('reportar: POST /reportes con el reporte en JSON; 204 es que salió', async () => {
    const { falso, pedidos } = fetchFalso(204, undefined);
    const reporte = { origen: 'coach', motivo: 'ofensiva', respuesta: 'R' } as const;
    await expect(cliente(falso).reportar(reporte)).resolves.toBeUndefined();
    expect(pedidos[0].url).toBe('http://192.168.0.10:3000/reportes');
    expect(pedidos[0].init.method).toBe('POST');
    expect(JSON.parse(pedidos[0].init.body as string)).toEqual(reporte);
  });

  test('reportar: el límite del día y el "no pudimos mandarlo" traen el mensaje de la API', async () => {
    const reporte = { origen: 'foto', motivo: 'otra', respuesta: 'R' } as const;
    const limite = 'Llegaste al límite de 5 reportes por hoy. Mañana tenés 5 reportes de nuevo.';
    expect(await errorDe(cliente(fetchFalso(429, { error: limite }).falso).reportar(reporte))).toMatchObject({
      tipo: 'limite',
      message: limite,
    });
    const noSalio = 'No pudimos mandar el reporte ahora. Probá más tarde.';
    expect(await errorDe(cliente(fetchFalso(503, { error: noSalio }).falso).reportar(reporte))).toMatchObject({
      tipo: 'no-disponible',
      message: noSalio,
    });
  });
});
