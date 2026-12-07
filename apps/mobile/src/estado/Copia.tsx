// La copia en la nube (solo con sesión), automática:
// - 30 segundos después del último cambio y al pasar la app a segundo plano: sube lo que cambió (sin bajar
//   nada: eso cambiaría los datos con la app en uso);
// - al abrir la app, al volver a ella después de un rato y con "Copiar ahora": completa, baja y junta lo que
//   cambió en otro celu (con la app desmontada un momento, como al borrar los datos), salvo en medio de un
//   entreno.
// Sin red, la copia queda para la próxima. Ver lib/copia/sincronizar.ts.
// Va dentro de Cuenta (necesita la sesión) y de Reinicio (para guardar lo bajado con la app desmontada).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { guardarEstadoCopia, leerEstadoCopiaGuardado, leerIdDispositivo, leerSesionEnCurso } from '../lib/almacenamiento';
import { crearClienteCopia } from '../lib/copia/apiCopia';
import { escucharCambios } from '../lib/copia/cambios';
import { leerEstadoCopia } from '../lib/copia/estado';
import { guardarDatosCopiables, leerDatosCopiables } from '../lib/copia/local';
import { sincronizar, type Dependencias, type Opciones } from '../lib/copia/sincronizar';
import { mensajeErrorCopia } from '../lib/copia/textos';
import type { Decision } from '../lib/copia/traer';
import { leerToken } from '../lib/cuenta/almacenSesion';
import { claveDia } from '../lib/pasosManuales';
import { useCuenta } from './Cuenta';
import { useReiniciarApp } from './Reinicio';

const ESPERA_CAMBIOS_MS = 30_000;
const COMPLETA_CADA_MS = 5 * 60_000;

export interface CopiaValor {
  activa: boolean; // hay sesión
  copiando: boolean;
  ultima: string | null; // ISO de la última copia completa
  error: string | null;
  // La nube ya tenía datos de la cuenta y falta elegir qué hacer con los de este celu.
  preguntar: boolean;
  // Si se muestra "¿Traer tus datos?" (no, después de "Ahora no", hasta que se vuelva a abrir desde Cuenta).
  mostrarPregunta: boolean;
  copiarAhora: () => Promise<void>;
  decidir: (decision: Decision) => Promise<void>;
  posponer: () => void;
  abrirPregunta: () => void;
}

const Contexto = createContext<CopiaValor | null>(null);

// Fuera del componente: la app se desmonta al guardar lo bajado y no tiene que volver a empezar.
let ultimaCompleta = 0;
let corriendo: Promise<unknown> | null = null;

export function ProveedorCopia({ children }: { children: ReactNode }) {
  const { sesion } = useCuenta();
  const reiniciar = useReiniciarApp();
  const cuenta = sesion?.cuenta.id ?? null;
  const [copiando, setCopiando] = useState(false);
  const [ultima, setUltima] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preguntar, setPreguntar] = useState(false);
  const [pospuesto, setPospuesto] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  const deps = useMemo<Dependencias>(
    () => ({
      cliente: crearClienteCopia({ dispositivo: leerIdDispositivo, sesion: leerToken }),
      leerLocal: leerDatosCopiables,
      guardarLocal: guardarDatosCopiables,
      conAppDesmontada: reiniciar,
      leerEstado: leerEstadoCopiaGuardado,
      guardarEstado: guardarEstadoCopia,
      hoy: () => claveDia(new Date()),
      ahora: () => new Date(),
    }),
    [reiniciar],
  );

  // Una sola sincronización a la vez. Si ya hay una, la automática no corre (la próxima la cubre) y la que pidió
  // el usuario ("Copiar ahora", "¿Traer tus datos?") la espera y corre después.
  const correr = useCallback(
    async (opciones: { completa: boolean; modo?: Opciones['modo']; esperar?: boolean }) => {
      if (!cuenta) return;
      if (corriendo && opciones.esperar) await corriendo.catch(() => {});
      if (corriendo) return;
      setCopiando(true);
      const tarea = (async () => {
        const enCurso = opciones.completa ? await leerSesionEnCurso().catch(() => null) : null;
        return sincronizar(cuenta, deps, { puedeCambiarLocal: opciones.completa && !enCurso, modo: opciones.modo });
      })();
      corriendo = tarea;
      try {
        const r = await tarea;
        if (opciones.completa) ultimaCompleta = Date.now();
        setPreguntar(r.resultado === 'preguntar');
        if (r.resultado === 'listo' && r.ultima) setUltima(r.ultima);
        setError(null);
      } catch (e) {
        setError(mensajeErrorCopia(e));
        throw e;
      } finally {
        corriendo = null;
        setCopiando(false);
      }
    },
    [cuenta, deps],
  );

  // Las automáticas no muestran el error más que en la pantalla Cuenta.
  const enSilencio = useCallback((opciones: { completa: boolean }) => void correr(opciones).catch(() => {}), [correr]);

  // Al tener sesión (al abrir la app o al entrar): lo guardado, y una completa si hace rato que no hay.
  useEffect(() => {
    if (!cuenta) return;
    let vigente = true;
    leerEstadoCopiaGuardado()
      .then((guardado) => {
        const estado = leerEstadoCopia(guardado, cuenta);
        if (!vigente) return;
        setUltima(estado?.ultima ?? null);
        setPreguntar(estado?.decision === 'pendiente');
      })
      .catch(() => {})
      .then(() => {
        if (vigente && Date.now() - ultimaCompleta > 60_000) enSilencio({ completa: true });
      });
    return () => {
      vigente = false;
    };
  }, [cuenta, enSilencio]);

  // 30 segundos después del último cambio.
  useEffect(() => {
    if (!cuenta) return;
    const dejar = escucharCambios(() => {
      if (espera.current) clearTimeout(espera.current);
      espera.current = setTimeout(() => {
        espera.current = null;
        enSilencio({ completa: false });
      }, ESPERA_CAMBIOS_MS);
    });
    return () => {
      dejar();
      if (espera.current) clearTimeout(espera.current);
      espera.current = null;
    };
  }, [cuenta, enSilencio]);

  // Al pasar a segundo plano, lo que esté esperando sube ya; al volver después de un rato, una completa.
  useEffect(() => {
    if (!cuenta) return;
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        if (espera.current) clearTimeout(espera.current);
        espera.current = null;
        enSilencio({ completa: false });
      } else if (estado === 'active' && Date.now() - ultimaCompleta > COMPLETA_CADA_MS) {
        enSilencio({ completa: true });
      }
    });
    return () => sub.remove();
  }, [cuenta, enSilencio]);

  const copiarAhora = useCallback(() => correr({ completa: true, esperar: true }), [correr]);
  const decidir = useCallback((decision: Decision) => correr({ completa: true, modo: decision, esperar: true }), [correr]);

  const posponer = useCallback(() => setPospuesto(true), []);
  const abrirPregunta = useCallback(() => setPospuesto(false), []);

  const valor = useMemo<CopiaValor>(
    () => ({
      activa: !!cuenta,
      copiando,
      ultima,
      error,
      preguntar,
      mostrarPregunta: !!cuenta && preguntar && !pospuesto,
      copiarAhora,
      decidir,
      posponer,
      abrirPregunta,
    }),
    [cuenta, copiando, ultima, error, preguntar, pospuesto, copiarAhora, decidir, posponer, abrirPregunta],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCopia(): CopiaValor {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useCopia tiene que usarse dentro de ProveedorCopia');
  return valor;
}
