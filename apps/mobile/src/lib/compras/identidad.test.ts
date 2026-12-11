import { armarIdentidad, idCompras } from './identidad';

jest.mock('../cuenta/almacenSesion', () => ({ leerToken: jest.fn(async () => null) }));
jest.mock('./compras', () => ({ moduloCompras: () => null }));

const CUENTA = '6e0c1f9a-2b3d-4c5e-8f70-1a2b3c4d5e6f';
const ANONIMO = `$RCAnonymousID:${'a1'.repeat(16)}`;

describe('idCompras', () => {
  test('el app_user_id del SDK si está configurado', async () => {
    const sdk = { isConfigured: async () => true, getAppUserID: async () => ANONIMO };
    expect(await idCompras(sdk)).toBe(ANONIMO);
  });

  test('null sin el módulo, sin configurar o si el SDK falla', async () => {
    expect(await idCompras(null)).toBeNull();
    expect(await idCompras({ isConfigured: async () => false, getAppUserID: async () => ANONIMO })).toBeNull();
    const falla = async (): Promise<string> => {
      throw new Error('sin configurar');
    };
    expect(await idCompras({ isConfigured: async () => true, getAppUserID: falla })).toBeNull();
  });
});

describe('armarIdentidad', () => {
  test('con el id de una cuenta va su sesión; con el anónimo, no', async () => {
    const token = jest.fn(async () => 'T'.repeat(43));
    expect(await armarIdentidad(CUENTA, token)).toEqual({ id: CUENTA, token: 'T'.repeat(43) });
    expect(await armarIdentidad(ANONIMO, token)).toEqual({ id: ANONIMO, token: null });
    expect(token).toHaveBeenCalledTimes(1);
  });

  test('sin id no hay identidad; si leer la sesión falla, va sin token', async () => {
    expect(await armarIdentidad(null, async () => 'x')).toBeNull();
    const falla = async (): Promise<string | null> => {
      throw new Error('SecureStore');
    };
    expect(await armarIdentidad(CUENTA, falla)).toEqual({ id: CUENTA, token: null });
  });
});
