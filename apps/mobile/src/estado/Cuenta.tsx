// La cuenta (login opcional). Sin sesión, la app funciona como siempre y los datos quedan en el celu.
// La sesión vive en SecureStore (lib/cuenta/almacenSesion.ts); acá se tiene en memoria para las pantallas.
// Va dentro de Reinicio: "Borrar mis datos" la vuelve a leer de cero.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { leerIdDispositivo } from '../lib/almacenamiento';
import { crearClienteCuenta, type ClienteCuenta } from '../lib/cuenta/apiCuenta';
import { almacenSesion, leerToken } from '../lib/cuenta/almacenSesion';
import type { Sesion } from '../lib/cuenta/sesion';

export interface CuentaValor {
  lista: boolean;
  sesion: Sesion | null;
  cliente: ClienteCuenta;
  // Guarda la sesión que devolvió la API al entrar.
  iniciar: (sesion: Sesion) => Promise<void>;
  // Olvida la sesión en este celu (los datos del celu quedan).
  olvidar: () => Promise<void>;
}

const Contexto = createContext<CuentaValor | null>(null);

export function ProveedorCuenta({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [lista, setLista] = useState(false);
  const cliente = useMemo(() => crearClienteCuenta({ dispositivo: leerIdDispositivo, sesion: leerToken }), []);

  useEffect(() => {
    let vigente = true;
    almacenSesion
      .leer()
      .catch(() => null) // si SecureStore falla, se sigue sin sesión
      .then((leida) => {
        if (!vigente) return;
        setSesion(leida);
        setLista(true);
      });
    return () => {
      vigente = false;
    };
  }, []);

  const iniciar = useCallback(async (nueva: Sesion) => {
    await almacenSesion.guardar(nueva);
    setSesion(nueva);
  }, []);

  const olvidar = useCallback(async () => {
    await almacenSesion.borrar();
    setSesion(null);
  }, []);

  const valor = useMemo(() => ({ lista, sesion, cliente, iniciar, olvidar }), [lista, sesion, cliente, iniciar, olvidar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCuenta(): CuentaValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useCuenta tiene que usarse dentro de ProveedorCuenta');
  return valor;
}
