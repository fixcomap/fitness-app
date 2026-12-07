// Los pesos anotados, guardados en el celu. "Borrar mis datos" los borra con todo lo demás (ver Reinicio), pero no
// toca lo que está en Apple Salud.
//
// Con "Peso en Apple Salud" prendido en Perfil (sólo iPhone): al abrir la app y al volver a ella se traen los
// pesos de Salud, y cada peso que se anota, edita o borra acá se anota, edita o borra también allá (ver
// lib/salud/pesoSalud.ts). Apagado no se lee ni se escribe nada en Salud y lo ya traído queda.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import {
  guardarPesos,
  guardarPesosSaludDescartados,
  leerPesos,
  leerPesosSaludDescartados,
} from '../lib/almacenamiento';
import { claveDia } from '../lib/pasosManuales';
import { anotarPeso, borrarPeso, editarPeso, type RegistroPeso } from '../lib/peso';
import { apiPesoSalud } from '../lib/salud/healthkit';
import { cambiosParaSalud, combinarPesosDeSalud, conIdExterno, sumarDescartados } from '../lib/salud/pesoSalud';
import {
  activarPesoEnSalud,
  mandarCambiosASalud,
  traerPesosDeSalud,
  type ResultadoActivar,
} from '../lib/salud/sincronizarPeso';
import { useDatosDelDia } from './DatosDelDia';

export interface PesoValor {
  listo: boolean;
  pesos: RegistroPeso[]; // ordenados por día, uno por día
  anotar: (kg: number, ahora?: Date) => string; // devuelve el día anotado
  editar: (id: string, kg: number) => void;
  borrar: (id: string) => void;
  // Apple Salud (sólo iPhone).
  saludPosible: boolean;
  saludActiva: boolean;
  activarSalud: () => Promise<ResultadoActivar>;
  apagarSalud: () => void;
}

const Contexto = createContext<PesoValor | null>(null);

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const diaDe = (iso: string) => claveDia(new Date(iso));

export function ProveedorPeso({ children }: { children: ReactNode }) {
  const [pesos, setPesos] = useState<RegistroPeso[]>([]);
  const [listo, setListo] = useState(false);
  const { config, cambiar } = useDatosDelDia();
  const saludPosible = Platform.OS === 'ios';
  const saludActiva = saludPosible && config.pesoAppleSalud;
  const api = useMemo(() => (saludPosible ? apiPesoSalud() : null), [saludPosible]);
  // Para que lo asíncrono use lo último (sin volver a crear las funciones).
  const activa = useRef(saludActiva);
  useEffect(() => {
    activa.current = saludActiva;
  }, [saludActiva]);
  const descartados = useRef<string[]>([]);

  useEffect(() => {
    let vigente = true;
    Promise.all([leerPesos(), leerPesosSaludDescartados()]).then(([leidos, fuera]) => {
      if (!vigente) return;
      descartados.current = fuera;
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

  // Lo que cambió desde la última vez va a Salud (si está activa). Los importados que se borraron o
  // reemplazaron se descartan siempre, así no vuelven al prenderla de nuevo.
  const anteriores = useRef<RegistroPeso[] | null>(null);
  useEffect(() => {
    if (!listo) return;
    const antes = anteriores.current;
    anteriores.current = pesos;
    if (!antes || antes === pesos) return;
    const cambios = cambiosParaSalud(antes, pesos);
    if (cambios.descartar.length > 0) {
      descartados.current = sumarDescartados(descartados.current, cambios.descartar);
      guardarPesosSaludDescartados(descartados.current).catch(() => {});
    }
    if (cambios.escribir.length === 0 && cambios.borrar.length === 0) return;
    mandarCambiosASalud(api, activa.current, cambios).then((escritos) => {
      if (escritos.length === 0) return;
      setPesos((p) => escritos.reduce<readonly RegistroPeso[]>((r, e) => conIdExterno(r, e.registro, e.uuid), p) as RegistroPeso[]);
    });
  }, [pesos, listo, api]);

  const traer = useCallback(() => {
    traerPesosDeSalud(api, activa.current, new Date()).then((muestras) => {
      if (!muestras || !activa.current) return;
      setPesos((p) => combinarPesosDeSalud(p, muestras, descartados.current, diaDe, nuevoId) as RegistroPeso[]);
    });
  }, [api]);

  // Al abrir la app (o al prender Salud) y cada vez que se vuelve a ella.
  useEffect(() => {
    if (!listo || !saludActiva) return;
    traer();
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') traer();
    });
    return () => suscripcion.remove();
  }, [listo, saludActiva, traer]);

  const activarSalud = useCallback(async () => {
    const resultado = await activarPesoEnSalud(api);
    if (resultado === 'activo') cambiar({ pesoAppleSalud: true });
    return resultado;
  }, [api, cambiar]);
  // No se borra nada: ni en Salud ni los pesos que se trajeron.
  const apagarSalud = useCallback(() => cambiar({ pesoAppleSalud: false }), [cambiar]);

  const anotar = useCallback((kg: number, ahora = new Date()) => {
    const dia = claveDia(ahora);
    setPesos((p) => anotarPeso(p, { kg, dia, medido: ahora.toISOString() }, nuevoId()));
    return dia;
  }, []);
  const editar = useCallback((id: string, kg: number) => setPesos((p) => editarPeso(p, id, kg)), []);
  const borrar = useCallback((id: string) => setPesos((p) => borrarPeso(p, id)), []);

  const valor = useMemo(
    () => ({ listo, pesos, anotar, editar, borrar, saludPosible, saludActiva, activarSalud, apagarSalud }),
    [listo, pesos, anotar, editar, borrar, saludPosible, saludActiva, activarSalud, apagarSalud],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePeso(): PesoValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('usePeso tiene que usarse dentro de ProveedorPeso');
  return valor;
}
