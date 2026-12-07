import { ErrorApi } from '../api';
import { errorDicho, LARGO_DICHO, limpiarDicho, SIN_COMIDA_DICHA } from './vozIa';

test('limpiarDicho: saca espacios y saltos de más; vacío es null; corta en el máximo', () => {
  expect(limpiarDicho('  dos empanadas\n\ny una   manzana ')).toBe('dos empanadas y una manzana');
  expect(limpiarDicho(' \n ')).toBeNull();
  expect(limpiarDicho('a'.repeat(LARGO_DICHO + 20))).toHaveLength(LARGO_DICHO);
});

test('errorDicho: el límite (compartido con la foto) tal cual, sin reintentar', () => {
  const limite = new ErrorApi('limite', 'Llegaste al límite de 10 fotos por hoy. Mañana tenés 10 fotos de nuevo.', 429);
  expect(errorDicho(limite)).toEqual({ mensaje: limite.message, reintentar: false });
});

test('errorDicho: sin conexión se puede reintentar; si la IA no lo entendió, su mensaje; otro 400, decirlo de nuevo', () => {
  expect(errorDicho(new ErrorApi('red', 'x'))).toMatchObject({ reintentar: true });
  const rechazo = new ErrorApi('pedido', 'No pudimos entender lo que comiste. Probá decirlo de otra forma', 422);
  expect(errorDicho(rechazo)).toEqual({ mensaje: rechazo.message, reintentar: false });
  expect(errorDicho(new ErrorApi('pedido', 'x', 400))).toEqual({ mensaje: SIN_COMIDA_DICHA, reintentar: false });
  expect(errorDicho(new Error('x'))).toMatchObject({ reintentar: true });
});
