// Sincronización con la app del reloj (Wear OS): publica el estado del entreno en cada cambio y aplica las
// acciones que llegan del reloj con las mismas funciones que las pantallas. El celu es la única fuente de
// verdad (ver lib/reloj/protocolo.ts). Sin reloj (o en iPhone) no hace nada.
import { useEffect, useRef } from 'react';

import { escucharAcciones, hayReloj, publicarEstado } from '../../modules/reloj';
import { buscarEjercicioPorId } from '../data/ejercicios';
import { usaPeso } from '../lib/entreno/progresion';
import { totalSeriesHechas } from '../lib/entreno/sesion';
import { aplicarAccion, esAccionDeSesion, estadoParaReloj, leerAccion } from '../lib/reloj/protocolo';
import { useEntreno, type EntrenoValor } from './Entreno';

export function SincronizarReloj() {
  const entreno = useEntreno();
  const { listo, enCurso, rutinas, armada } = entreno;

  // Lo último del entreno, para que las acciones no usen un estado viejo.
  const actual = useRef<EntrenoValor>(entreno);
  useEffect(() => {
    actual.current = entreno;
  }, [entreno]);

  useEffect(() => {
    if (!hayReloj || !listo) return;
    const estado = estadoParaReloj({ enCurso, rutinas, armada: armada.ejercicios.length, datosDe: buscarEjercicioPorId, ahora: new Date() });
    publicarEstado(JSON.stringify(estado));
  }, [listo, enCurso, rutinas, armada]);

  useEffect(
    () =>
      escucharAcciones((json) => {
        const accion = leerAccion(json);
        const e = actual.current;
        if (!accion || !e.listo) return;
        if (accion.tipo === 'empezarArmada') {
          e.empezar();
        } else if (accion.tipo === 'empezarRutina') {
          const rutina = e.rutinas.find((r) => r.id === accion.rutina);
          if (rutina) e.empezarRutina(rutina);
        } else if (esAccionDeSesion(accion)) {
          if (e.enCurso?.id !== accion.sesion) return;
          if (accion.tipo === 'terminar') {
            // Como en el celu: sin ninguna serie tildada, la sesión no se guarda.
            if (totalSeriesHechas(e.enCurso) === 0) e.descartar();
            else e.terminar();
            return;
          }
          e.actualizar((s) =>
            aplicarAccion(s, accion, {
              conPeso: (i) => {
                const datos = buscarEjercicioPorId(s.ejercicios[i]?.ejercicioId ?? '');
                return datos ? usaPeso(datos.equipo) : true;
              },
              ahora: new Date(),
            }),
          );
        }
      }),
    [],
  );

  return null;
}
