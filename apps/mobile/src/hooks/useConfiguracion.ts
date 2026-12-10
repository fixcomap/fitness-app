import { useCallback, useEffect, useMemo, useState } from 'react';

import { guardarConfiguracion, leerConfiguracionGuardada } from '../lib/almacenamiento';
import { programarRecordatorioPeso } from '../lib/avisoPeso';
import { programarRecordatorioResumen } from '../lib/avisoResumen';
import { validarMetaAgua } from '../lib/agua';
import { CONFIGURACION_POR_DEFECTO, validarMetaPasos, type Configuracion } from '../lib/configuracion';
import type { RecordatorioPeso } from '../lib/recordatorioPeso';

// Configuración del usuario guardada en el celu: la meta de pasos, si el peso se ve en Inicio, el
// recordatorio de pesarse y si se registra el agua.
export function useConfiguracion() {
  const [config, setConfig] = useState<Configuracion>(CONFIGURACION_POR_DEFECTO);

  useEffect(() => {
    let vigente = true;
    leerConfiguracionGuardada().then((leida) => {
      if (!vigente) return;
      setConfig(leida);
      // Los avisos del recordatorio se programan de a tandas: al abrir la app se programan los que siguen.
      if (leida.recordatorioPeso.activo) programarRecordatorioPeso(leida.recordatorioPeso, { pedirPermiso: false });
      if (leida.recordatorioResumen.activo) {
        programarRecordatorioResumen(leida.recordatorioResumen, { pedirPermiso: false });
      }
    });
    return () => {
      vigente = false;
    };
  }, []);

  // Devuelve la meta guardada, o null si no es válida.
  const cambiarMetaPasos = useCallback((valor: number) => {
    const meta = validarMetaPasos(valor);
    if (meta === null) return null;
    setConfig((actual) => {
      const nueva = { ...actual, metaPasos: meta };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
    return meta;
  }, []);

  const cambiarMostrarPesoEnInicio = useCallback((mostrarPesoEnInicio: boolean) => {
    setConfig((actual) => {
      const nueva = { ...actual, mostrarPesoEnInicio };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
  }, []);

  const cambiarRegistrarAgua = useCallback((registrarAgua: boolean) => {
    setConfig((actual) => {
      const nueva = { ...actual, registrarAgua };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
  }, []);

  // null: vuelve a calcularse por el peso. Devuelve la meta guardada, o null si no es válida.
  const cambiarMetaAgua = useCallback((valor: number | null) => {
    const meta = valor === null ? null : validarMetaAgua(valor);
    if (valor !== null && meta === null) return null;
    setConfig((actual) => {
      const nueva = { ...actual, metaAguaMl: meta };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
    return meta;
  }, []);

  // Cambia una parte de la configuración y la guarda (para lo que no necesita validar nada).
  const cambiar = useCallback((parte: Partial<Configuracion>) => {
    setConfig((actual) => {
      const nueva = { ...actual, ...parte };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
  }, []);

  // Sólo lo guarda: programar los avisos lo hace quien lo cambia (avisoPeso.ts), que pide el permiso.
  const cambiarRecordatorioPeso = useCallback((recordatorioPeso: RecordatorioPeso) => {
    setConfig((actual) => {
      const nueva = { ...actual, recordatorioPeso };
      guardarConfiguracion(nueva).catch(() => {});
      return nueva;
    });
  }, []);

  return useMemo(
    () => ({
      config,
      cambiarMetaPasos,
      cambiarMostrarPesoEnInicio,
      cambiarRecordatorioPeso,
      cambiarRegistrarAgua,
      cambiarMetaAgua,
      cambiar,
    }),
    [config, cambiarMetaPasos, cambiarMostrarPesoEnInicio, cambiarRecordatorioPeso, cambiarRegistrarAgua, cambiarMetaAgua, cambiar],
  );
}
