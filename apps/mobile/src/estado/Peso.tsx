// Los pesos anotados, guardados en el celu. "Borrar mis datos" los borra con todo lo demás (ver Reinicio).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { guardarPesos, leerPesos } from '../lib/almacenamiento';
import { claveDia } from '../lib/pasosManuales';
import { anotarPeso, borrarPeso, editarPeso, type RegistroPeso } from '../lib/peso';

export interface PesoValor {
  listo: boolean;
  pesos: RegistroPeso[]; // ordenados por día, uno por día
  anotar: (kg: number, ahora?: Date) => string; // devuelve el día anotado
  editar: (id: string, kg: number) => void;
  borrar: (id: string) => void;
}

const Contexto = createContext<PesoValor | null>(null);

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function ProveedorPeso({ children }: { children: ReactNode }) {
  const [pesos, setPesos] = useState<RegistroPeso[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    leerPesos().then((leidos) => {
      if (!vigente) return;
      setPesos(leidos);
      setListo(true);
    });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    if (listo) guardarPesos(pesos).catch(() => {});
  }, [pesos, listo]);

  const anotar = useCallback((kg: number, ahora = new Date()) => {
    const dia = claveDia(ahora);
    setPesos((p) => anotarPeso(p, { kg, dia, medido: ahora.toISOString() }, nuevoId()));
    return dia;
  }, []);
  const editar = useCallback((id: string, kg: number) => setPesos((p) => editarPeso(p, id, kg)), []);
  const borrar = useCallback((id: string) => setPesos((p) => borrarPeso(p, id)), []);

  const valor = useMemo(() => ({ listo, pesos, anotar, editar, borrar }), [listo, pesos, anotar, editar, borrar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePeso(): PesoValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('usePeso tiene que usarse dentro de ProveedorPeso');
  return valor;
}
