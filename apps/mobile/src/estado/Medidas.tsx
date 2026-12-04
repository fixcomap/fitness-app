// Las mediciones con cinta (y la grasa corporal estimada), guardadas en el celu. "Borrar mis datos" las borra
// con todo lo demás (ver Reinicio).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { guardarMediciones, leerMediciones } from '../lib/almacenamiento';
import {
  anotarMedicion,
  borrarMedicion,
  type DatosPersona,
  type MedicionCuerpo,
  type MedidasCuerpo,
} from '../lib/grasaCorporal';
import { claveDia } from '../lib/pasosManuales';

export interface MedidasValor {
  listo: boolean;
  mediciones: MedicionCuerpo[]; // ordenadas por día, una por día
  anotar: (medidas: MedidasCuerpo, persona: DatosPersona, ahora?: Date) => void;
  borrar: (id: string) => void;
}

const Contexto = createContext<MedidasValor | null>(null);

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function ProveedorMedidas({ children }: { children: ReactNode }) {
  const [mediciones, setMediciones] = useState<MedicionCuerpo[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    leerMediciones().then((leidas) => {
      if (!vigente) return;
      setMediciones(leidas);
      setListo(true);
    });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    if (listo) guardarMediciones(mediciones).catch(() => {});
  }, [mediciones, listo]);

  const anotar = useCallback((medidas: MedidasCuerpo, persona: DatosPersona, ahora = new Date()) => {
    setMediciones((m) =>
      anotarMedicion(m, { ...medidas, ...persona, dia: claveDia(ahora), medido: ahora.toISOString() }, nuevoId()),
    );
  }, []);
  const borrar = useCallback((id: string) => setMediciones((m) => borrarMedicion(m, id)), []);

  const valor = useMemo(() => ({ listo, mediciones, anotar, borrar }), [listo, mediciones, anotar, borrar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useMedidas(): MedidasValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useMedidas tiene que usarse dentro de ProveedorMedidas');
  return valor;
}
