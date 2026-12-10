// Las mediciones con cinta (y la grasa corporal estimada) y las estimaciones de grasa con foto (solo el rango y
// la fecha), guardadas en el celu. "Borrar mis datos" las borra con todo lo demás (ver Reinicio).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { guardarGrasaFoto, guardarMediciones, leerGrasaFoto, leerMediciones } from '../lib/almacenamiento';
import {
  anotarMedicion,
  borrarMedicion,
  type DatosPersona,
  type MedicionCuerpo,
  type MedidasCuerpo,
} from '../lib/grasaCorporal';
import {
  anotarEstimacionFoto,
  borrarEstimacionFoto,
  type EstimacionFoto,
  type RangoGrasaFoto,
} from '../lib/grasaFoto';
import { claveDia } from '../lib/pasosManuales';

export interface MedidasValor {
  listo: boolean;
  mediciones: MedicionCuerpo[]; // ordenadas por día, una por día
  anotar: (medidas: MedidasCuerpo, persona: DatosPersona, ahora?: Date) => void;
  borrar: (id: string) => void;
  estimacionesFoto: EstimacionFoto[]; // grasa con foto, ordenadas por día, una por día
  anotarFoto: (rango: RangoGrasaFoto, ahora?: Date) => void;
  borrarFoto: (id: string) => void;
}

const Contexto = createContext<MedidasValor | null>(null);

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function ProveedorMedidas({ children }: { children: ReactNode }) {
  const [mediciones, setMediciones] = useState<MedicionCuerpo[]>([]);
  const [estimacionesFoto, setEstimacionesFoto] = useState<EstimacionFoto[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    Promise.all([leerMediciones(), leerGrasaFoto()]).then(([leidas, fotos]) => {
      if (!vigente) return;
      setMediciones(leidas);
      setEstimacionesFoto(fotos);
      setListo(true);
    });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    if (listo) guardarMediciones(mediciones).catch(() => {});
  }, [mediciones, listo]);

  useEffect(() => {
    if (listo) guardarGrasaFoto(estimacionesFoto).catch(() => {});
  }, [estimacionesFoto, listo]);

  const anotar = useCallback((medidas: MedidasCuerpo, persona: DatosPersona, ahora = new Date()) => {
    setMediciones((m) =>
      anotarMedicion(m, { ...medidas, ...persona, dia: claveDia(ahora), medido: ahora.toISOString() }, nuevoId()),
    );
  }, []);
  const borrar = useCallback((id: string) => setMediciones((m) => borrarMedicion(m, id)), []);
  const anotarFoto = useCallback((rango: RangoGrasaFoto, ahora = new Date()) => {
    setEstimacionesFoto((e) => anotarEstimacionFoto(e, rango, claveDia(ahora), ahora.toISOString(), nuevoId()));
  }, []);
  const borrarFoto = useCallback((id: string) => setEstimacionesFoto((e) => borrarEstimacionFoto(e, id)), []);

  const valor = useMemo(
    () => ({ listo, mediciones, anotar, borrar, estimacionesFoto, anotarFoto, borrarFoto }),
    [listo, mediciones, anotar, borrar, estimacionesFoto, anotarFoto, borrarFoto],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useMedidas(): MedidasValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useMedidas tiene que usarse dentro de ProveedorMedidas');
  return valor;
}
