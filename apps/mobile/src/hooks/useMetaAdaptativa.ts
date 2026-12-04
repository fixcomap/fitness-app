import { useCallback, useMemo } from 'react';

import { useComidas } from '../estado/Comidas';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { useEntreno } from '../estado/Entreno';
import { usePerfil } from '../estado/Perfil';
import { usePeso } from '../estado/Peso';
import { estimarMeta, type ResultadoMeta } from '../lib/analisis/metaAdaptativa';
import { inicioDeSemana } from '../lib/fechas';
import { claveDia } from '../lib/pasosManuales';
import { metasNutricion } from '../lib/perfil';

export interface MetaAdaptativa {
  activa: boolean;
  resultado: ResultadoMeta | null; // null si está apagada
  pendiente: boolean; // hay una propuesta que todavía no se respondió esta semana
  aceptar: () => void; // pasa a la meta nueva (kcal personalizadas)
  dejarPasar: () => void; // sigue con la de ahora hasta la semana que viene
}

// La meta de kcal que se ajusta sola (Perfil → Metas). Se propone una vez por semana: aceptada o dejada pasar,
// vuelve el lunes siguiente. Nunca cambia la meta sin que el usuario acepte.
export function useMetaAdaptativa(ahora: Date = new Date()): MetaAdaptativa {
  const { perfil, guardar } = usePerfil();
  const { config, cambiar, totalDelDia } = useDatosDelDia();
  const { registros: diario } = useComidas();
  const { historial: sesiones } = useEntreno();
  const { pesos } = usePeso();
  const hoy = claveDia(ahora);
  const lunes = claveDia(inicioDeSemana(ahora));
  const activa = config.metaAdaptativa;

  const resultado = useMemo(() => {
    if (!activa || !perfil) return null;
    return estimarMeta({
      hoy,
      perfil,
      metaActual: metasNutricion(perfil).kcal,
      diario,
      pesos,
      sesiones,
      totalDelDia,
    });
  }, [activa, perfil, hoy, diario, pesos, sesiones, totalDelDia]);

  const pendiente = resultado?.tipo === 'propuesta' && config.metaAdaptativaRespondida !== lunes;

  const aceptar = useCallback(() => {
    if (!perfil || resultado?.tipo !== 'propuesta') return;
    guardar({ ...perfil, kcalPersonalizadas: resultado.metaNueva });
    cambiar({ metaAdaptativaRespondida: lunes });
  }, [perfil, resultado, guardar, cambiar, lunes]);
  const dejarPasar = useCallback(() => cambiar({ metaAdaptativaRespondida: lunes }), [cambiar, lunes]);

  return { activa, resultado, pendiente, aceptar, dejarPasar };
}
