// El agua del día, toma por toma, guardada en el celu, y el objetivo según el peso: la tendencia si hay pesos
// anotados, si no el del perfil. "Borrar mis datos" la borra con todo lo demás (ver Reinicio).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { agregarToma, borrarToma, objetivoAgua, type OrigenAgua, type TomaAgua } from '../lib/agua';
import { guardarAgua, leerAgua } from '../lib/almacenamiento';
import { claveDia } from '../lib/pasosManuales';
import { resumenPeso } from '../lib/peso';
import { usePerfilActual } from './Perfil';
import { usePeso } from './Peso';

export interface AguaValor {
  listo: boolean;
  tomas: TomaAgua[];
  objetivo: number; // ml por día
  // Suma una toma (hoy, salvo que se diga otro día); devuelve su id, para poder deshacerla.
  sumar: (ml: number, opciones?: { dia?: string; origen?: OrigenAgua; ahora?: Date }) => string;
  borrar: (id: string) => void;
  reemplazar: (tomas: TomaAgua[]) => void; // lo usan las acciones del coach (aplicar y deshacer)
}

const Contexto = createContext<AguaValor | null>(null);

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function ProveedorAgua({ children }: { children: ReactNode }) {
  const perfil = usePerfilActual();
  const { pesos } = usePeso();
  const [tomas, setTomas] = useState<TomaAgua[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    leerAgua().then((leidas) => {
      if (!vigente) return;
      setTomas(leidas);
      setListo(true);
    });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    if (listo) guardarAgua(tomas).catch(() => {});
  }, [tomas, listo]);

  const pesoKg = resumenPeso(pesos, claveDia(new Date())).tendencia ?? perfil.pesoKg;
  const objetivo = objetivoAgua(pesoKg);

  const sumar = useCallback(
    (ml: number, { dia, origen = 'app', ahora = new Date() }: { dia?: string; origen?: OrigenAgua; ahora?: Date } = {}) => {
      const id = nuevoId();
      const hoy = claveDia(ahora);
      setTomas((t) => agregarToma(t, { id, dia: dia ?? hoy, ml, creado: ahora.toISOString(), origen }, hoy));
      return id;
    },
    [],
  );
  const borrar = useCallback((id: string) => setTomas((t) => borrarToma(t, id)), []);

  const reemplazar = useCallback((nuevas: TomaAgua[]) => setTomas(nuevas), []);

  const valor = useMemo(
    () => ({ listo, tomas, objetivo, sumar, borrar, reemplazar }),
    [listo, tomas, objetivo, sumar, borrar, reemplazar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAgua(): AguaValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useAgua tiene que usarse dentro de ProveedorAgua');
  return valor;
}
