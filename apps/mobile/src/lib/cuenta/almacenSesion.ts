// La capa fina sobre SecureStore y AsyncStorage para la sesión (la lógica está en sesion.ts, con tests).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { crearAlmacenSesion } from './sesion';

const OPCIONES: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const almacenSesion = crearAlmacenSesion(
  {
    leer: (clave) => SecureStore.getItemAsync(clave, OPCIONES),
    guardar: (clave, valor) => SecureStore.setItemAsync(clave, valor, OPCIONES),
    borrar: (clave) => SecureStore.deleteItemAsync(clave, OPCIONES),
  },
  {
    leer: (clave) => AsyncStorage.getItem(clave),
    guardar: (clave, valor) => AsyncStorage.setItem(clave, valor),
    borrar: (clave) => AsyncStorage.removeItem(clave),
  },
);

// El token para los pedidos a la API, o null sin sesión.
export async function leerToken(): Promise<string | null> {
  return (await almacenSesion.leer())?.token ?? null;
}
