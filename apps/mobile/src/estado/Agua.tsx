// El agua del día, toma por toma, guardada en el celu, y el objetivo: la meta de Perfil si se escribió a mano,
// si no según el peso (la tendencia si hay pesos anotados, si no el del perfil). "Borrar mis datos" la borra con todo lo demás (ver Reinicio).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { agregarToma, borrarToma, objetivoAgua, objetivoAguaDe, type OrigenAgua, type TomaAgua } from '../lib/agua';
import { guardarAgua, leerAgua } from '../lib/almacenamiento';
import { claveDia } from '../lib/pasosManuales';
import { resumenPeso } from '../lib/peso';
import { useDatosDelDia } from './DatosDelDia';
import { usePerfilActual } from './Perfil';
import { usePeso } from './Peso';

export interface AguaValor {
  listo: boolean;
  tomas: TomaAgua[];
  objetivo: number; // ml por día: la meta de Perfil si se escribió a mano, si no la del peso
  objetivoPorPeso: number; // 35 ml/kg, para mostrarlo en Perfil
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
  const { config } = useDatosDelDia();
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
  const objetivoPorPeso = objetivoAgua(pesoKg);
  const objetivo = objetivoAguaDe(pesoKg, config.metaAguaMl);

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
    () => ({ listo, tomas, objetivo, objetivoPorPeso, sumar, borrar, reemplazar }),
    [listo, tomas, objetivo, objetivoPorPeso, sumar, borrar, reemplazar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAgua(): AguaValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useAgua tiene que usarse dentro de ProveedorAgua');
  return valor;
}
