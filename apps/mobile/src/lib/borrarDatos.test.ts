import { ErrorApi } from './api';
import { borrarMisDatos, mensajeErrorBorrado } from './borrarDatos';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

describe('borrarMisDatos', () => {
  test('borra primero en el servidor y después en el celu', async () => {
    const orden: string[] = [];
    await borrarMisDatos({
      borrarEnServidor: async () => {
        orden.push('servidor');
      },
      borrarEnCelu: async () => {
        orden.push('celu');
      },
    });
    expect(orden).toEqual(['servidor', 'celu']);
  });

  test('si el servidor falla, no borra nada del celu y propaga el error', async () => {
    const borrarEnCelu = jest.fn(async () => {});
    const error = new ErrorApi('red', 'sin red');
    await expect(
      borrarMisDatos({
        borrarEnServidor: async () => {
          throw error;
        },
        borrarEnCelu,
      }),
    ).rejects.toBe(error);
    expect(borrarEnCelu).not.toHaveBeenCalled();
  });
});

describe('mensajeErrorBorrado', () => {
  test('sin conexión pide revisarla; aclara siempre que no se borró nada', () => {
    expect(mensajeErrorBorrado(new ErrorApi('red', 'x'))).toMatch(/^No pudimos conectarnos/);
    expect(mensajeErrorBorrado(new ErrorApi('tiempo', 'x'))).toMatch(/^No pudimos conectarnos/);
    expect(mensajeErrorBorrado(new ErrorApi('servidor', 'x', 500))).toMatch(/^No pudimos borrar tus datos/);
    expect(mensajeErrorBorrado(new Error('otro'))).toMatch(/^No pudimos borrar tus datos/);
    for (const e of [new ErrorApi('red', 'x'), new Error('otro')]) {
      expect(mensajeErrorBorrado(e)).toMatch(/Todavía no se borró nada\.$/);
    }
  });
});
