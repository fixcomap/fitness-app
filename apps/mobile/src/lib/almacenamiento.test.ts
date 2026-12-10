import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TomaAgua } from './agua';
import {
  borrarTodoEnCelu,
  guardarAgua,
  guardarMediciones,
  guardarPesos,
  leerAgua,
  leerMediciones,
  leerPesos,
} from './almacenamiento';
import type { MedicionCuerpo } from './grasaCorporal';
import type { RegistroPeso } from './peso';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const peso: RegistroPeso = { id: 'a', dia: '2026-12-03', medido: '2026-12-03T08:00:00.000Z', kg: 79.4, origen: 'app' };

beforeEach(() => AsyncStorage.clear());
afterEach(() => jest.useRealTimers());

// Al guardar se agrega la fecha de modificación (ver modificado.ts).
const conFecha = <T extends object>(x: T) => ({ ...x, modificado: expect.any(String) });

test('los pesos se guardan y se leen', async () => {
  await guardarPesos([peso]);
  expect(await leerPesos()).toEqual([conFecha(peso)]);
});

const medicion: MedicionCuerpo = {
  id: 'm',
  dia: '2026-12-04',
  medido: '2026-12-04T08:00:00.000Z',
  sexo: 'hombre',
  alturaCm: 180,
  cuelloCm: 38,
  cinturaCm: 85,
  porcentaje: 16.1,
  margen: 3,
};

test('las mediciones se guardan y se leen', async () => {
  await guardarMediciones([medicion]);
  expect(await leerMediciones()).toEqual([conFecha(medicion)]);
});

const toma: TomaAgua = { id: 't', dia: '2026-12-04', ml: 250, creado: '2026-12-04T08:00:00.000Z', origen: 'app' };

test('el agua se guarda y se lee', async () => {
  await guardarAgua([toma]);
  expect(await leerAgua()).toEqual([conFecha(toma)]);
});

test('"Borrar mis datos" también borra los pesos, las mediciones y el agua', async () => {
  await guardarPesos([peso]);
  await guardarMediciones([medicion]);
  await guardarAgua([toma]);
  await borrarTodoEnCelu();
  expect(await leerPesos()).toEqual([]);
  expect(await leerMediciones()).toEqual([]);
  expect(await leerAgua()).toEqual([]);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

test('la fecha de modificación: se pone al cambiar y se conserva si no cambió', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-06T10:00:00.000Z') });
  await guardarPesos([peso, { ...peso, id: 'b', dia: '2026-12-04' }]);
  jest.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));
  // La pantalla tiene los pesos sin la fecha y cambia solo "b".
  await guardarPesos([peso, { ...peso, id: 'b', dia: '2026-12-04', kg: 79 }]);
  const fechas = Object.fromEntries((await leerPesos()).map((p) => [p.id, p.modificado]));
  expect(fechas).toEqual({ a: '2026-12-06T10:00:00.000Z', b: '2026-12-07T15:00:00.000Z' });
});
