import { ErrorApi, errorDeRespuesta } from '../api';
import {
  hayQuePedirOtro,
  limpiarCodigo,
  limpiarEmail,
  MENSAJES_ENTRAR,
  mensajeErrorCodigo,
  mensajeErrorEntrar,
  nombreDelCelu,
  pareceEmail,
  SEGUNDOS_REENVIO,
  URL_PRIVACIDAD,
  URL_TERMINOS,
} from './entrar';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

describe('los datos que escribe el usuario', () => {
  test('el email: se limpia y se controla antes de mandarlo', () => {
    expect(limpiarEmail('  Ana@Mail.COM ')).toBe('ana@mail.com');
    expect(pareceEmail(' ana@mail.com ')).toBe(true);
    for (const malo of ['', 'ana', 'ana@', 'ana@mail', 'ana @mail.com']) expect(pareceEmail(malo)).toBe(false);
  });

  test('el código: solo números y hasta 6, aunque lo pegue con espacios o con texto', () => {
    expect(limpiarCodigo('123 456')).toBe('123456');
    expect(limpiarCodigo('Tu código: 012345')).toBe('012345');
    expect(limpiarCodigo('12345678')).toBe('123456');
    expect(limpiarCodigo('abc')).toBe('');
  });

  test('el nombre del celu no lleva datos del usuario', () => {
    expect(nombreDelCelu('ios')).toBe('iPhone');
    expect(nombreDelCelu('android')).toBe('Android');
    expect(nombreDelCelu('web')).toBeNull();
  });

  test('los links a la política de privacidad y a los términos', () => {
    expect(URL_PRIVACIDAD).toBe('https://fixcomap.com/unamas/privacidad/');
    expect(URL_TERMINOS).toBe('https://fixcomap.com/unamas/terminos/');
  });

  test('se puede pedir otro código al minuto', () => {
    expect(SEGUNDOS_REENVIO).toBe(60);
  });
});

describe('errores al pedir el código', () => {
  test('tope diario de mails: siempre "No pudimos mandarte el código ahora, probá en un rato"', () => {
    const conMensaje = errorDeRespuesta(503, { error: 'No pudimos mandarte el código ahora, probá en un rato.', motivo: 'mails' });
    const sinMensaje = errorDeRespuesta(503, { motivo: 'mails' });
    const otroTexto = errorDeRespuesta(503, { error: 'otra cosa', motivo: 'mails' });
    for (const e of [conMensaje, sinMensaje, otroTexto]) {
      expect(mensajeErrorCodigo(e)).toBe('No pudimos mandarte el código ahora, probá en un rato.');
    }
  });

  test('muchos códigos para el mismo email', () => {
    expect(mensajeErrorCodigo(errorDeRespuesta(429, { motivo: 'codigos' }))).toBe(MENSAJES_ENTRAR.muchosCodigos);
    // El límite por IP (sin motivo) también.
    expect(mensajeErrorCodigo(errorDeRespuesta(429, null))).toBe(MENSAJES_ENTRAR.muchosCodigos);
  });

  test('sin conexión, cuentas apagadas, email inválido y cualquier otra cosa', () => {
    expect(mensajeErrorCodigo(new ErrorApi('red', 'x'))).toBe(MENSAJES_ENTRAR.sinConexion);
    expect(mensajeErrorCodigo(new ErrorApi('tiempo', 'x'))).toBe(MENSAJES_ENTRAR.sinConexion);
    expect(mensajeErrorCodigo(errorDeRespuesta(503, { error: 'Las cuentas no están…' }))).toBe(MENSAJES_ENTRAR.apagadas);
    expect(mensajeErrorCodigo(errorDeRespuesta(400, { error: 'Ese email no es válido.' }))).toBe('Ese email no es válido.');
    expect(mensajeErrorCodigo(errorDeRespuesta(500, null))).toBe(MENSAJES_ENTRAR.generico);
    expect(mensajeErrorCodigo(new Error('?'))).toBe(MENSAJES_ENTRAR.generico);
  });
});

describe('errores al entrar', () => {
  test('código incorrecto, agotado o vencido: el mensaje de la API', () => {
    const incorrecto = errorDeRespuesta(400, { error: 'El código no es correcto. Te quedan 4 intentos.', motivo: 'incorrecto', quedan: 4 });
    expect(mensajeErrorEntrar(incorrecto)).toBe('El código no es correcto. Te quedan 4 intentos.');
    expect(hayQuePedirOtro(incorrecto)).toBe(false);
    for (const motivo of ['agotado', 'vencido']) {
      const e = errorDeRespuesta(400, { error: `mensaje ${motivo}`, motivo });
      expect(mensajeErrorEntrar(e)).toBe(`mensaje ${motivo}`);
      expect(hayQuePedirOtro(e)).toBe(true);
    }
  });

  test('sin conexión, demasiados intentos seguidos y lo demás', () => {
    expect(mensajeErrorEntrar(new ErrorApi('red', 'x'))).toBe(MENSAJES_ENTRAR.sinConexion);
    expect(mensajeErrorEntrar(errorDeRespuesta(429, null))).toMatch(/Esperá un minuto/);
    expect(mensajeErrorEntrar(errorDeRespuesta(500, null))).toBe(MENSAJES_ENTRAR.generico);
    expect(hayQuePedirOtro(new Error('?'))).toBe(false);
  });
});
