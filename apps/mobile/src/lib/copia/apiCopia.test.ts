import { ErrorApi } from '../api';
import { crearClienteCopia, leerListaCopia } from './apiCopia';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const ID = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';
const URL = 'http://192.168.0.10:3000';
const TOKEN = 'b'.repeat(43);

function fetchFalso(status: number, cuerpo: unknown) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const falso = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    return { ok: status >= 200 && status < 300, status, json: async () => cuerpo } as Response;
  }) as unknown as typeof fetch;
  return { falso, pedidos };
}
const cliente = (f: typeof fetch, token: string | null = TOKEN) =>
  crearClienteCopia({ url: URL, fetch: f, dispositivo: async () => ID, sesion: async () => token });
const headers = (init: RequestInit) => init.headers as Record<string, string>;

test('leer la lista: sección y versión de cada una; algo raro es null', () => {
  const lista = { secciones: [{ seccion: 'perfil', version: 3, bytes: 100, actualizada: 'x' }], bytes: 100 };
  expect(leerListaCopia(lista)).toEqual([{ seccion: 'perfil', version: 3 }]);
  expect(leerListaCopia({ secciones: [{ seccion: 'perfil', version: -1 }] })).toBeNull();
  expect(leerListaCopia({ secciones: [{ seccion: 2, version: 1 }] })).toBeNull();
  expect(leerListaCopia(null)).toBeNull();
});

test('listar: GET /copia con la sesión', async () => {
  const { falso, pedidos } = fetchFalso(200, { secciones: [] });
  expect(await cliente(falso).listar()).toEqual([]);
  expect(pedidos[0].url).toBe(`${URL}/copia`);
  expect(headers(pedidos[0].init).Authorization).toBe(`Bearer ${TOKEN}`);
});

test('leer: la sección con el mes en la ruta; si no está, null', async () => {
  const { falso, pedidos } = fetchFalso(200, { seccion: 'comidas:2026-12', version: 2, datos: [{ id: 'c1' }] });
  expect(await cliente(falso).leer('comidas:2026-12')).toEqual({ version: 2, datos: [{ id: 'c1' }] });
  expect(pedidos[0].url).toBe(`${URL}/copia/comidas%3A2026-12`);
  expect(await cliente(fetchFalso(404, { error: 'x' }).falso).leer('perfil')).toBeNull();
});

test('subir: PUT con la versión de la que se parte y los datos; 409 es conflicto', async () => {
  const { falso, pedidos } = fetchFalso(200, { version: 4, actualizada: 'x' });
  expect(await cliente(falso).subir('perfil', 3, { nombre: 'Ana' })).toEqual({ ok: true, version: 4 });
  expect(pedidos[0].init.method).toBe('PUT');
  expect(JSON.parse(pedidos[0].init.body as string)).toEqual({ version: 3, datos: { nombre: 'Ana' } });

  const conflicto = fetchFalso(409, { error: 'Otro celu cambió esta sección.', motivo: 'version', version: 5 });
  expect(await cliente(conflicto.falso).subir('perfil', 3, {})).toEqual({ ok: false });
});

test('borrar: DELETE de la sección con la sesión (204)', async () => {
  const { falso, pedidos } = fetchFalso(204, null);
  await expect(cliente(falso).borrar('comidas:2026-05')).resolves.toBeUndefined();
  expect(pedidos[0].init.method).toBe('DELETE');
  expect(pedidos[0].url).toBe(`${URL}/copia/comidas%3A2026-05`);
  expect(headers(pedidos[0].init).Authorization).toBe(`Bearer ${TOKEN}`);
});

test('los otros errores se tiran: sin sesión, sesión vencida, copia apagada', async () => {
  await expect(cliente(fetchFalso(200, {}).falso, null).listar()).rejects.toMatchObject({ tipo: 'sesion' });
  await expect(cliente(fetchFalso(401, {}).falso).subir('perfil', 0, {})).rejects.toMatchObject({ tipo: 'sesion', status: 401 });
  const apagada = cliente(fetchFalso(503, { error: 'apagada', motivo: 'copia' }).falso).leer('perfil');
  await expect(apagada).rejects.toBeInstanceOf(ErrorApi);
  await expect(cliente(fetchFalso(200, { nada: 1 }).falso).subir('perfil', 0, {})).rejects.toMatchObject({ tipo: 'respuesta' });
});
