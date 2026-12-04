import AsyncStorage from '@react-native-async-storage/async-storage';

import { borrarTodoEnCelu, guardarMediciones, guardarPesos, leerMediciones, leerPesos } from './almacenamiento';
import type { MedicionCuerpo } from './grasaCorporal';
import type { RegistroPeso } from './peso';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const peso: RegistroPeso = { id: 'a', dia: '2026-12-03', medido: '2026-12-03T08:00:00.000Z', kg: 79.4, origen: 'app' };

beforeEach(() => AsyncStorage.clear());

test('los pesos se guardan y se leen', async () => {
  await guardarPesos([peso]);
  expect(await leerPesos()).toEqual([peso]);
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
  expect(await leerMediciones()).toEqual([medicion]);
});

test('"Borrar mis datos" también borra los pesos y las mediciones', async () => {
  await guardarPesos([peso]);
  await guardarMediciones([medicion]);
  await borrarTodoEnCelu();
  expect(await leerPesos()).toEqual([]);
  expect(await leerMediciones()).toEqual([]);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});
