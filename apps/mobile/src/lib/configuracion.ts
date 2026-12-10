// Configuración del usuario. Los valores por defecto viven acá; los que el
// usuario cambia se guardan en el celu (ver almacenamiento).

import { validarMetaAgua } from './agua';
import {
  leerRecordatorioResumen,
  RECORDATORIO_RESUMEN_POR_DEFECTO,
  type RecordatorioResumen,
} from './recordatorioResumen';
import { leerRecordatorioPeso, RECORDATORIO_PESO_POR_DEFECTO, type RecordatorioPeso } from './recordatorioPeso';
import { leerModificado } from './modificado';

export interface Configuracion {
  metaPasos: number;
  mostrarPesoEnInicio: boolean; // hay quien prefiere no verlo todos los días
  recordatorioPeso: RecordatorioPeso; // apagado por defecto
  registrarAgua: boolean; // si se apaga, no se ven las tarjetas de agua (lo anotado queda guardado); apagado para los nuevos
  metaAguaMl: number | null; // null: la calcula el peso (35 ml/kg); con un número, queda fija
  pesoEnResumen: boolean; // el peso en "Tu semana" (cambio, estancamiento, recomposición); se puede apagar
  recordatorioResumen: RecordatorioResumen; // aviso de los lunes, apagado por defecto
  resumenCerrado: string | null; // el lunes de la última tarjeta de "Tu semana" cerrada en Inicio
  metaAdaptativa: boolean; // meta de kcal que se ajusta sola (propone, no aplica); apagada por defecto
  metaAdaptativaRespondida: string | null; // el lunes de la semana en que se aceptó o se dejó pasar la propuesta
  pesoAppleSalud: boolean; // leer y escribir el peso en Apple Salud (sólo iPhone); apagado por defecto
  avisoSinPasosCerrado: boolean; // se cerró el aviso "No recibimos pasos" (Android): no vuelve a aparecer
  modificado?: string; // ISO: la última vez que se cambió (para juntar la copia en la nube)
}

export const CONFIGURACION_POR_DEFECTO: Configuracion = {
  metaPasos: 10000,
  mostrarPesoEnInicio: true,
  recordatorioPeso: RECORDATORIO_PESO_POR_DEFECTO,
  // Prendido para quien no lo tiene guardado: así quedan los usuarios de antes. A los nuevos se les apaga al
  // terminar el onboarding (configuracionUsuarioNuevo).
  registrarAgua: true,
  metaAguaMl: null,
  pesoEnResumen: true,
  recordatorioResumen: RECORDATORIO_RESUMEN_POR_DEFECTO,
  resumenCerrado: null,
  metaAdaptativa: false,
  metaAdaptativaRespondida: null,
  pesoAppleSalud: false,
  avisoSinPasosCerrado: false,
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export const META_PASOS_MINIMA = 1000;
export const META_PASOS_MAXIMA = 50000;

// Devuelve la meta redondeada a la centena, o null si no es válida.
export function validarMetaPasos(valor: number): number | null {
  if (!Number.isFinite(valor)) return null;
  const redondeada = Math.round(valor / 100) * 100;
  if (redondeada < META_PASOS_MINIMA || redondeada > META_PASOS_MAXIMA) return null;
  return redondeada;
}

// Combina lo guardado con los valores por defecto, descartando lo que no sea válido.
export function leerConfiguracion(guardada: unknown): Configuracion {
  const config = { ...CONFIGURACION_POR_DEFECTO };
  if (guardada && typeof guardada === 'object' && 'metaPasos' in guardada) {
    const meta = validarMetaPasos(Number((guardada as { metaPasos: unknown }).metaPasos));
    if (meta !== null) config.metaPasos = meta;
  }
  if (guardada && typeof guardada === 'object' && 'mostrarPesoEnInicio' in guardada) {
    const mostrar = (guardada as { mostrarPesoEnInicio: unknown }).mostrarPesoEnInicio;
    if (typeof mostrar === 'boolean') config.mostrarPesoEnInicio = mostrar;
  }
  if (guardada && typeof guardada === 'object' && 'recordatorioPeso' in guardada) {
    config.recordatorioPeso = leerRecordatorioPeso((guardada as { recordatorioPeso: unknown }).recordatorioPeso);
  }
  if (guardada && typeof guardada === 'object' && 'registrarAgua' in guardada) {
    const registrar = (guardada as { registrarAgua: unknown }).registrarAgua;
    if (typeof registrar === 'boolean') config.registrarAgua = registrar;
  }
  if (guardada && typeof guardada === 'object' && 'metaAguaMl' in guardada) {
    const meta = (guardada as { metaAguaMl: unknown }).metaAguaMl;
    if (typeof meta === 'number') config.metaAguaMl = validarMetaAgua(meta);
  }
  if (guardada && typeof guardada === 'object') {
    const g = guardada as Record<string, unknown>;
    if (typeof g.pesoEnResumen === 'boolean') config.pesoEnResumen = g.pesoEnResumen;
    if ('recordatorioResumen' in g) config.recordatorioResumen = leerRecordatorioResumen(g.recordatorioResumen);
    if (typeof g.resumenCerrado === 'string' && DIA.test(g.resumenCerrado)) config.resumenCerrado = g.resumenCerrado;
    if (typeof g.metaAdaptativa === 'boolean') config.metaAdaptativa = g.metaAdaptativa;
    if (typeof g.pesoAppleSalud === 'boolean') config.pesoAppleSalud = g.pesoAppleSalud;
    if (typeof g.avisoSinPasosCerrado === 'boolean') config.avisoSinPasosCerrado = g.avisoSinPasosCerrado;
    if (typeof g.metaAdaptativaRespondida === 'string' && DIA.test(g.metaAdaptativaRespondida)) {
      config.metaAdaptativaRespondida = g.metaAdaptativaRespondida;
    }
    Object.assign(config, leerModificado(g.modificado));
  }
  return config;
}

// La configuración de un usuario nuevo, al terminar el onboarding: "Registrar el agua" apagado. Si ya había un
// valor guardado (por ejemplo, de la copia en la nube), se respeta.
export function configuracionUsuarioNuevo(guardada: unknown): Configuracion {
  const config = leerConfiguracion(guardada);
  const tieneAgua =
    !!guardada && typeof guardada === 'object' && typeof (guardada as { registrarAgua?: unknown }).registrarAgua === 'boolean';
  return tieneAgua ? config : { ...config, registrarAgua: false };
}
