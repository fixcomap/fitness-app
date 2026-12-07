// "Borrar mis datos" y "Borrar cuenta", con el mismo final: la app desmontada, sin avisos programados, sin la
// sesión en SecureStore y sin nada en AsyncStorage, y de vuelta al onboarding.
// Sin sesión: DELETE /usuario y el celu (lib/borrarDatos.ts). Con sesión: además DELETE /cuenta, en el orden de
// lib/cuenta/salir.ts. Con la sesión iniciada no hay "borrar mis datos" sin borrar la cuenta: si no, quedaría
// en el servidor una cuenta que el usuario cree borrada.
import { useCallback, useMemo } from 'react';

import { useCuenta } from '../estado/Cuenta';
import { useReiniciarApp } from '../estado/Reinicio';
import { borrarTodoEnCelu, leerIdDispositivo } from '../lib/almacenamiento';
import { crearClienteApi } from '../lib/api';
import { cancelarTodosLosAvisos } from '../lib/avisos';
import { borrarMisDatos } from '../lib/borrarDatos';
import { almacenSesion } from '../lib/cuenta/almacenSesion';
import { borrarCuentaYDatos } from '../lib/cuenta/salir';

export function useBorrarDatos(): { conCuenta: boolean; borrar: () => Promise<void> } {
  const reiniciar = useReiniciarApp();
  const { sesion, cliente: cuenta } = useCuenta();
  const api = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo }), []);
  const conCuenta = sesion !== null;

  const borrarEnCelu = useCallback(
    () =>
      reiniciar(async () => {
        await cancelarTodosLosAvisos();
        await almacenSesion.borrar();
        await borrarTodoEnCelu();
      }),
    [reiniciar],
  );

  const borrar = useCallback(
    () =>
      conCuenta
        ? borrarCuentaYDatos({
            borrarUsuario: () => api.borrarUsuario(),
            borrarCuenta: () => cuenta.borrarCuenta(),
            borrarEnCelu,
          })
        : borrarMisDatos({ borrarEnServidor: () => api.borrarUsuario(), borrarEnCelu }),
    [conCuenta, api, cuenta, borrarEnCelu],
  );

  return { conCuenta, borrar };
}
