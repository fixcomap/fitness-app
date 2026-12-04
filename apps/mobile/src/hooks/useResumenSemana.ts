import { useMemo } from 'react';

import { useAgua } from '../estado/Agua';
import { useComidas } from '../estado/Comidas';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { useEntreno } from '../estado/Entreno';
import { usePeso } from '../estado/Peso';
import { lunesSemanaPasada, resumirSemana, type DatosSemana, type ResumenSemana } from '../lib/analisis/semana';
import { restarDias } from '../lib/comida/diario';
import { claveDia } from '../lib/pasosManuales';

export interface ResumenesSemana {
  datos: DatosSemana;
  actual: ResumenSemana; // la última semana terminada (lunes a domingo)
  anterior: ResumenSemana; // la de antes, para comparar
}

// "Tu semana": la última semana terminada y la anterior. El agua solo si se registra; el peso solo si no se
// apagó en Perfil ("Peso en Tu semana").
export function useResumenSemana(ahora: Date = new Date()): ResumenesSemana {
  const { registros: diario } = useComidas();
  const { historial: sesiones } = useEntreno();
  const { totalDelDia, config } = useDatosDelDia();
  const { tomas } = useAgua();
  const { pesos } = usePeso();
  const hoy = claveDia(ahora);
  return useMemo(() => {
    const datos: DatosSemana = {
      diario,
      sesiones,
      totalDelDia,
      tomas: config.registrarAgua ? tomas : null,
      pesos: config.pesoEnResumen ? pesos : null,
    };
    const [a, m, d] = hoy.split('-').map(Number);
    const lunes = lunesSemanaPasada(new Date(a, m - 1, d));
    return { datos, actual: resumirSemana(lunes, datos), anterior: resumirSemana(restarDias(lunes, 7), datos) };
  }, [diario, sesiones, totalDelDia, tomas, pesos, config.registrarAgua, config.pesoEnResumen, hoy]);
}
