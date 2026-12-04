import AsyncStorage from '@react-native-async-storage/async-storage';

import { borrarTodoEnCelu, guardarPesos, leerPesos } from './almacenamiento';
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

test('"Borrar mis datos" también borra los pesos', async () => {
  await guardarPesos([peso]);
  await borrarTodoEnCelu();
  expect(await leerPesos()).toEqual([]);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});
