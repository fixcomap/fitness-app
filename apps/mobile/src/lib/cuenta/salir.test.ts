import { crearClienteApi, ErrorApi } from '../api';
import { crearClienteCuenta } from './apiCuenta';
import {
  borrarCuentaYDatos,
  cerrarSesion,
  esSesionVencida,
  mensajeErrorBorrarCuenta,
  textoMetodos,
  textoSesiones,
} from './salir';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const fallo = (tipo: ErrorApi['tipo']) => async () => {
  throw new ErrorApi(tipo, 'x');
};

describe('cerrar sesión', () => {
  test('la cierra en el servidor y después la olvida en el celu', async () => {
    const orden: string[] = [];
    const r = await cerrarSesion({
      cerrarEnServidor: async () => void orden.push('servidor'),
      olvidarEnCelu: async () => void orden.push('celu'),
    });
    expect([r, orden]).toEqual([true, ['servidor', 'celu']]);
  });

  test('sin conexión la olvida igual en el celu', async () => {
    const olvidarEnCelu = jest.fn(async () => {});
    expect(await cerrarSesion({ cerrarEnServidor: fallo('red'), olvidarEnCelu })).toBe(false);
    expect(olvidarEnCelu).toHaveBeenCalled();
  });

  test('si ya estaba vencida (401), cuenta como cerrada', async () => {
    expect(await cerrarSesion({ cerrarEnServidor: fallo('sesion'), olvidarEnCelu: async () => {} })).toBe(true);
  });
});

describe('borrar cuenta', () => {
  test('llama a DELETE /usuario y a DELETE /cuenta, y después borra el celu', async () => {
    const orden: string[] = [];
    await borrarCuentaYDatos({
      borrarUsuario: async () => void orden.push('DELETE /usuario'),
      borrarCuenta: async () => void orden.push('DELETE /cuenta'),
      borrarEnCelu: async () => void orden.push('celu'),
    });
    expect(orden).toEqual(['DELETE /usuario', 'DELETE /cuenta', 'celu']);
  });

  test('con el cliente de verdad: los dos pedidos a la API, con el token en el de la cuenta', async () => {
    const pedidos: { metodo?: string; url: string; auth?: string }[] = [];
    const fetchFalso = (async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      pedidos.push({ metodo: init.method, url, auth: headers.Authorization });
      return { ok: true, status: 204, json: async () => null } as Response;
    }) as unknown as typeof fetch;
    const opciones = {
      url: 'http://api',
      fetch: fetchFalso,
      dispositivo: async () => '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e',
      sesion: async () => 'c'.repeat(43),
    };
    const api = crearClienteApi(opciones);
    const cuenta = crearClienteCuenta(opciones);
    const borrarEnCelu = jest.fn(async () => {});
    await borrarCuentaYDatos({ borrarUsuario: () => api.borrarUsuario(), borrarCuenta: () => cuenta.borrarCuenta(), borrarEnCelu });
    expect(pedidos).toEqual([
      { metodo: 'DELETE', url: 'http://api/usuario', auth: undefined },
      { metodo: 'DELETE', url: 'http://api/cuenta', auth: `Bearer ${'c'.repeat(43)}` },
    ]);
    expect(borrarEnCelu).toHaveBeenCalled();
  });

  test('si DELETE /cuenta falla, no se borra nada del celu (se puede reintentar con la misma sesión)', async () => {
    const borrarEnCelu = jest.fn(async () => {});
    await expect(
      borrarCuentaYDatos({ borrarUsuario: async () => {}, borrarCuenta: fallo('red'), borrarEnCelu }),
    ).rejects.toBeInstanceOf(ErrorApi);
    expect(borrarEnCelu).not.toHaveBeenCalled();
  });

  test('si DELETE /usuario falla, ni se intenta borrar la cuenta ni el celu', async () => {
    const borrarCuenta = jest.fn(async () => {});
    const borrarEnCelu = jest.fn(async () => {});
    await expect(borrarCuentaYDatos({ borrarUsuario: fallo('servidor'), borrarCuenta, borrarEnCelu })).rejects.toThrow();
    expect(borrarCuenta).not.toHaveBeenCalled();
    expect(borrarEnCelu).not.toHaveBeenCalled();
  });

  test('los mensajes aclaran que la cuenta no se borró', () => {
    expect(mensajeErrorBorrarCuenta(new ErrorApi('red', 'x'))).toMatch(/^No pudimos conectarnos.*Tu cuenta no se borró\.$/);
    expect(mensajeErrorBorrarCuenta(new ErrorApi('sesion', 'x'))).toMatch(/^Tu sesión venció.*no se borró\.$/);
    expect(mensajeErrorBorrarCuenta(new Error('?'))).toMatch(/^No pudimos borrar tu cuenta.*no se borró\.$/);
  });
});

test('textos de la pantalla Cuenta', () => {
  expect(textoMetodos(['email', 'google'])).toBe('Código por mail, Google');
  expect(textoSesiones(1)).toBe('Sesión iniciada solo en este celu.');
  expect(textoSesiones(3)).toBe('Sesión iniciada en 3 celus.');
  expect(esSesionVencida(new ErrorApi('sesion', 'x'))).toBe(true);
  expect(esSesionVencida(new ErrorApi('red', 'x'))).toBe(false);
});
