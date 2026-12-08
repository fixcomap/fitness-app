import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  guardarAgua,
  guardarChatCoach,
  guardarConfiguracion,
  guardarDiarioComidas,
  guardarEstadoCopia,
  guardarHistorial,
  guardarPerfil,
  guardarPesos,
  guardarRutinas,
  guardarSesionEnCurso,
  leerEstadoCopiaGuardado,
} from '../almacenamiento';
import { CONFIGURACION_POR_DEFECTO } from '../configuracion';
import { escucharCambios } from './cambios';
import { leerEstadoCopia } from './estado';
import { PERFIL_EJEMPLO } from './paraTests';
import { mensajeErrorCopia, textoUltimaCopia } from './textos';
import { ErrorApi } from '../api';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

beforeEach(() => AsyncStorage.clear());

test('guardar algo que entra en la copia avisa; lo que no entra, no', async () => {
  const oyente = jest.fn();
  const dejar = escucharCambios(oyente);
  try {
    await guardarPesos([]);
    await guardarAgua([]);
    await guardarDiarioComidas([]);
    await guardarRutinas([]);
    await guardarPerfil(PERFIL_EJEMPLO);
    await guardarConfiguracion(CONFIGURACION_POR_DEFECTO);
    expect(oyente).toHaveBeenCalledTimes(6);
    oyente.mockClear();
    await guardarChatCoach([]);
    await guardarHistorial([]);
    await guardarSesionEnCurso(null);
    expect(oyente).not.toHaveBeenCalled();
  } finally {
    dejar();
  }
  await guardarPesos([]);
  expect(oyente).not.toHaveBeenCalled();
});

test('el estado de la copia se guarda y vale solo para su cuenta', async () => {
  const estado = { cuenta: 'a', decision: 'lista', secciones: { pesos: { version: 2, hash: 'h', base: { p1: 'x' } } }, ultima: null };
  await guardarEstadoCopia(estado);
  const leido = await leerEstadoCopiaGuardado();
  expect(leerEstadoCopia(leido, 'a')).toEqual(estado);
  expect(leerEstadoCopia(leido, 'otra')).toBeNull();
  expect(leerEstadoCopia({ ...estado, decision: 'quizas' }, 'a')).toBeNull();
  // Una sección rota se descarta sin perder las demás.
  const conRota = { ...estado, secciones: { ...estado.secciones, rota: { version: -1, hash: 'h', base: 'x' } } };
  expect(Object.keys(leerEstadoCopia(conRota, 'a')?.secciones ?? {})).toEqual(['pesos']);
});

test('cuándo fue la última copia', () => {
  const ahora = new Date(2026, 11, 7, 15, 30);
  expect(textoUltimaCopia(new Date(2026, 11, 7, 15, 29, 40).toISOString(), ahora)).toBe('recién');
  expect(textoUltimaCopia(new Date(2026, 11, 7, 15, 25).toISOString(), ahora)).toBe('hace 5 min');
  expect(textoUltimaCopia(new Date(2026, 11, 7, 9, 5).toISOString(), ahora)).toBe('hoy a las 09:05');
  expect(textoUltimaCopia(new Date(2026, 11, 6, 22, 0).toISOString(), ahora)).toBe('el 6/12 a las 22:00');
  expect(textoUltimaCopia('nada', ahora)).toBe('—');
});

test('por qué no se pudo copiar', () => {
  expect(mensajeErrorCopia(new ErrorApi('red', 'x'))).toBe('Sin conexión: la copia se hace cuando vuelva.');
  expect(mensajeErrorCopia(new ErrorApi('sesion', 'x', 401))).toMatch(/sesión venció/);
  expect(mensajeErrorCopia(new ErrorApi('no-disponible', 'x', 503))).toMatch(/no está disponible/);
  expect(mensajeErrorCopia(new ErrorApi('pedido', 'x', 413))).toMatch(/tamaño/);
  expect(mensajeErrorCopia(new Error('x'))).toBe('No pudimos hacer la copia. Probá de nuevo en un rato.');
});
