// Lo que la app le manda a /coach: los últimos mensajes de la charla y un resumen de los datos del
// celular (perfil, últimos 7 días y rutinas). El catálogo de ejercicios no va: lo tiene la API.
// Tiene que pasar la validación de la API (apps/api/src/ia/coach.js, esquemaPedidoCoach).
// Funciones puras.
import { kcalCaminata } from '../actividad/calculos';
import type { TotalDelDia } from '../actividad/semana';
import { nutrientesRegistro, type RegistroComida } from '../comida/diario';
import { sumarNutrientes, textoCantidad } from '../comida/porciones';
import { duracionMs } from '../entreno/resumen';
import type { Rutina } from '../entreno/rutinas';
import type { SesionGuardada } from '../entreno/tipos';
import { sumarDias } from '../fechas';
import { claveDia } from '../pasosManuales';
import { metasNutricion, type Lugar, type Nivel, type ObjetivoEntreno, type PerfilUsuario } from '../perfil';
import type { Objetivo, Sexo } from '../calorias';
import { totalDelDia as aguaDelDia, type TomaAgua } from '../agua';
import { cambioTendencia, redondearKg, tendenciaPeso, type RegistroPeso } from '../peso';
import type { ResultadoMeta } from '../analisis/metaAdaptativa';
import type { ResumenSemana } from '../analisis/semana';

// El chat guarda 40 mensajes en el celular; a la API van solo los últimos 10.
export const MAXIMO_MENSAJES_GUARDADOS = 40;
export const MAXIMO_MENSAJES_API = 10;
// Límites de la API (si se pasan, el pedido entero da 400).
export const MAXIMO_TEXTO_MENSAJE = 2000;
const MAXIMO_COMIDAS_DIA = 40;
const MAXIMO_TEXTO_COMIDA = 80;
const MAXIMO_ENTRENOS_DIA = 5;
const MAXIMO_NOMBRE_ENTRENO = 60;
const MAXIMO_RUTINAS = 14;
const MAXIMO_EJERCICIOS_RUTINA = 30;
const MAXIMO_NOMBRE_RUTINA = 40;
const MAXIMO_PASOS_DIA = 200_000;
const MAXIMO_DURACION_MIN = 600;
const MAXIMO_META_PASOS = 100_000;
const MAXIMO_AGUA_DIA = 30_000;
const DIAS_RESUMEN = 7;

export interface MensajeChat {
  rol: 'usuario' | 'coach';
  texto: string;
}

export interface DiaResumen {
  fecha: string; // 'AAAA-MM-DD'
  kcal: number;
  proteinas: number;
  carbos: number;
  grasas: number;
  comidas: string[]; // "Empanada de carne (2 empanadas)"
  entrenos: { nombre: string; ejercicios: number; duracionMin: number }[];
  pasos: number;
  kcalActividad: number; // caminata + entrenos, como en el resumen del día
  aguaMl?: number; // solo si registra el agua
}

export interface ContextoCoach {
  hoy: string; // 'AAAA-MM-DD' en hora local del celular
  perfil: {
    nombre?: string;
    sexo: Sexo;
    edad: number;
    alturaCm: number;
    pesoKg: number;
    objetivoPeso: Objetivo;
    objetivo: ObjetivoEntreno;
    diasEntrenoPorSemana: number;
    // Solo si los eligió: sin ellos, el coach asume intermedio y gym, y los pregunta si arma una rutina.
    nivel?: Nivel;
    lugar?: Lugar;
    kcalObjetivo: number;
    proteinasObjetivo: number; // g por día, el mismo objetivo que muestra la app
    metaPasos: number;
    // Solo si registra el agua: sin esto, la API no deja que el coach la cargue (ni la menciona).
    objetivoAguaMl?: number;
  };
  ultimos7Dias: DiaResumen[]; // hoy y los 6 días anteriores, del más viejo al más nuevo
  // Solo si anotó algún peso. La tendencia, no el peso de un día; los cambios, si hay pesos de antes.
  peso?: PesoCoach;
  // Solo en el chat: la última semana terminada (y la anterior) y la meta que se ajusta sola, si está activa.
  semana?: { actual: SemanaCoach; anterior?: SemanaCoach };
  metaAdaptativa?: MetaAdaptativaCoach;
  rutinas: Rutina[];
}

export interface PesoCoach {
  tendenciaKg: number;
  ultimoPesaje: string; // 'AAAA-MM-DD'
  cambio7DiasKg?: number;
  cambio30DiasKg?: number;
}

export interface SemanaCoach {
  desde: string;
  hasta: string;
  diasConComidas: number;
  kcalPromedio?: number;
  proteinaPromedio?: number;
  entrenos: number;
  pasosPromedio: number;
  aguaPromedioMl?: number;
  cambioPesoKg?: number;
}

export interface MetaAdaptativaCoach {
  estado: ResultadoMeta['tipo'];
  gastoEstimado?: number;
  metaActual?: number;
  metaPropuesta?: number;
}

// Lo que acepta la API: sin los que no hay (null), dentro de sus límites.
export function semanaParaCoach(r: ResumenSemana): SemanaCoach {
  const acotado = (x: number, max: number) => Math.min(Math.max(0, Math.round(x)), max);
  return {
    desde: r.desde,
    hasta: r.hasta,
    diasConComidas: r.diasConComidas,
    ...(r.kcalPromedio !== null ? { kcalPromedio: acotado(r.kcalPromedio, 20000) } : {}),
    ...(r.proteinaPromedio !== null ? { proteinaPromedio: acotado(r.proteinaPromedio, 2000) } : {}),
    entrenos: Math.min(r.entrenos, 50),
    pasosPromedio: acotado(r.pasosPromedio, 200000),
    ...(r.aguaPromedioMl !== null ? { aguaPromedioMl: acotado(r.aguaPromedioMl, 30000) } : {}),
    ...(r.cambioPesoKg !== null && Math.abs(r.cambioPesoKg) <= 30 ? { cambioPesoKg: r.cambioPesoKg } : {}),
  };
}

export function metaParaCoach(r: ResultadoMeta): MetaAdaptativaCoach {
  if (r.tipo === 'faltanDatos') return { estado: r.tipo };
  const gastoEstimado = Math.min(Math.max(0, r.estimacion.gasto), 10000);
  if (r.tipo === 'faltanComidas') return { estado: r.tipo, gastoEstimado };
  return { estado: r.tipo, gastoEstimado, metaActual: r.metaActual, metaPropuesta: r.metaNueva };
}

export interface PedidoCoach {
  mensajes: MensajeChat[];
  contexto: ContextoCoach;
}

export interface DatosCoach {
  ahora: Date;
  perfil: PerfilUsuario;
  diario: readonly RegistroComida[];
  sesiones: readonly SesionGuardada[];
  rutinas: readonly Rutina[];
  totalDelDia: TotalDelDia; // pasos del día (historial + sensor + cargas manuales)
  metaPasos: number; // de la configuración
  // El agua, solo si la registra ("Registrar el agua" en Perfil); si no, null o sin pasar.
  agua?: { tomas: readonly TomaAgua[]; objetivoMl: number } | null;
  pesos?: readonly RegistroPeso[]; // los anotados (solo el chat: el consejo del día no los usa)
  // Solo el chat. null o sin pasar: no va. anterior null: no hay con qué comparar.
  semana?: { actual: ResumenSemana; anterior: ResumenSemana | null } | null;
  metaAdaptativa?: ResultadoMeta | null; // null: apagada
}

// Lo que acepta la API (y un peso posible).
const LIMITES_TENDENCIA = { min: 30, max: 300 } as const;
const LIMITE_CAMBIO = { 7: 30, 30: 60 } as const;

// La tendencia del peso hasta hoy y cuánto cambió en 7 y 30 días. Sin pesos (o con uno fuera de lo posible),
// nada: el coach no lo menciona. Los pesos de días futuros no cuentan.
export function pesoParaCoach(pesos: readonly RegistroPeso[], hoy: string): PesoCoach | undefined {
  const puntos = tendenciaPeso(pesos.filter((p) => p.dia <= hoy));
  const ultimo = puntos.at(-1);
  if (!ultimo) return undefined;
  const tendenciaKg = redondearKg(ultimo.tendencia);
  if (tendenciaKg < LIMITES_TENDENCIA.min || tendenciaKg > LIMITES_TENDENCIA.max) return undefined;
  const cambio = (dias: 7 | 30) => {
    const kg = cambioTendencia(puntos, hoy, dias);
    return kg === null || Math.abs(kg) > LIMITE_CAMBIO[dias] ? undefined : redondearKg(kg) + 0; // + 0: sin −0
  };
  const cambio7DiasKg = cambio(7);
  const cambio30DiasKg = cambio(30);
  return {
    tendenciaKg,
    ultimoPesaje: ultimo.dia,
    ...(cambio7DiasKg !== undefined ? { cambio7DiasKg } : {}),
    ...(cambio30DiasKg !== undefined ? { cambio30DiasKg } : {}),
  };
}

const recortar = (texto: string, maximo: number) => texto.trim().slice(0, maximo);
const redondear = (x: number) => Math.max(0, Math.round(x));

// Los últimos 10 mensajes con texto. Si al recortar queda primero uno del coach, se saca:
// la charla tiene que empezar por el usuario (Claude lo exige).
export function mensajesParaApi(mensajes: readonly MensajeChat[]): MensajeChat[] {
  const conTexto = mensajes
    .map((m) => ({ rol: m.rol, texto: recortar(m.texto, MAXIMO_TEXTO_MENSAJE) }))
    .filter((m) => m.texto.length > 0);
  const ultimos = conTexto.slice(-MAXIMO_MENSAJES_API);
  const primero = ultimos.findIndex((m) => m.rol === 'usuario');
  return primero < 0 ? [] : ultimos.slice(primero);
}

function resumenDia(fecha: string, d: DatosCoach): DiaResumen {
  const registros = d.diario.filter((r) => r.dia === fecha);
  const total = sumarNutrientes(registros.map(nutrientesRegistro));
  const sesiones = d.sesiones.filter((s) => claveDia(new Date(s.fin)) === fecha);
  const pasos = Math.min(redondear(d.totalDelDia(fecha).pasos), MAXIMO_PASOS_DIA);
  const kcalEntrenos = sesiones.reduce((t, s) => t + s.kcal, 0);
  return {
    fecha,
    kcal: redondear(total.kcal),
    proteinas: redondear(total.proteinas),
    carbos: redondear(total.carbos),
    grasas: redondear(total.grasas),
    comidas: registros
      .slice(0, MAXIMO_COMIDAS_DIA)
      .map((r) => recortar(`${r.alimento.nombre} (${textoCantidad(r.alimento, r.cantidad)})`, MAXIMO_TEXTO_COMIDA)),
    entrenos: sesiones.slice(0, MAXIMO_ENTRENOS_DIA).map((s) => ({
      nombre: recortar(s.nombre, MAXIMO_NOMBRE_ENTRENO),
      ejercicios: s.ejercicios.length,
      duracionMin: Math.min(redondear(duracionMs(s) / 60_000), MAXIMO_DURACION_MIN),
    })),
    pasos,
    kcalActividad: kcalCaminata(pasos, d.perfil.alturaCm, d.perfil.pesoKg) + redondear(kcalEntrenos),
    ...(d.agua ? { aguaMl: Math.min(redondear(aguaDelDia(d.agua.tomas, fecha)), MAXIMO_AGUA_DIA) } : {}),
  };
}

export function armarContexto(d: DatosCoach): ContextoCoach {
  const { perfil } = d;
  const metas = metasNutricion(perfil);
  const dias = Array.from({ length: DIAS_RESUMEN }, (_, i) => claveDia(sumarDias(d.ahora, i - (DIAS_RESUMEN - 1))));
  const peso = d.pesos ? pesoParaCoach(d.pesos, claveDia(d.ahora)) : undefined;
  return {
    hoy: claveDia(d.ahora),
    perfil: {
      ...(perfil.nombre.trim() ? { nombre: perfil.nombre.trim() } : {}),
      sexo: perfil.sexo,
      edad: perfil.edad,
      alturaCm: perfil.alturaCm,
      pesoKg: perfil.pesoKg,
      objetivoPeso: perfil.objetivoPeso,
      objetivo: perfil.objetivo,
      diasEntrenoPorSemana: perfil.diasEntrenoPorSemana,
      ...(perfil.nivel ? { nivel: perfil.nivel } : {}),
      ...(perfil.lugar ? { lugar: perfil.lugar } : {}),
      kcalObjetivo: metas.kcal,
      proteinasObjetivo: metas.proteinas,
      metaPasos: Math.min(redondear(d.metaPasos), MAXIMO_META_PASOS),
      ...(d.agua ? { objetivoAguaMl: redondear(d.agua.objetivoMl) } : {}),
    },
    ultimos7Dias: dias.map((fecha) => resumenDia(fecha, d)),
    ...(peso ? { peso } : {}),
    ...(d.semana
      ? {
          semana: {
            actual: semanaParaCoach(d.semana.actual),
            ...(d.semana.anterior ? { anterior: semanaParaCoach(d.semana.anterior) } : {}),
          },
        }
      : {}),
    ...(d.metaAdaptativa ? { metaAdaptativa: metaParaCoach(d.metaAdaptativa) } : {}),
    rutinas: d.rutinas.slice(0, MAXIMO_RUTINAS).map((r) => ({
      id: r.id,
      nombre: recortar(r.nombre, MAXIMO_NOMBRE_RUTINA),
      dias: [...r.dias],
      ejercicios: r.ejercicios.slice(0, MAXIMO_EJERCICIOS_RUTINA).map((e) => ({ ...e, rango: { ...e.rango } })),
    })),
  };
}

// null si no hay ningún mensaje del usuario para mandar (la API pide que el último sea suyo).
export function armarPedido(mensajes: readonly MensajeChat[], datos: DatosCoach): PedidoCoach | null {
  const recortados = mensajesParaApi(mensajes);
  if (recortados.at(-1)?.rol !== 'usuario') return null;
  return { mensajes: recortados, contexto: armarContexto(datos) };
}
