// Meta de kcal que se ajusta sola (opcional, apagada por defecto). Con lo que comió y cómo se movió la
// tendencia del peso se estima el gasto real (lo que haría falta para no subir ni bajar), y una vez por semana
// se propone una meta nueva según el objetivo del perfil. Nunca se aplica sola: se muestra la cuenta y el
// usuario la acepta o no. Funciones puras.
import type { TotalDelDia } from '../actividad/semana';
import { kcalCaminata } from '../actividad/calculos';
import { MINIMO_KCAL, metabolismoBasal, type Objetivo } from '../calorias';
import { restarDias, type RegistroComida } from '../comida/diario';
import { kcalEntrenoDelDia } from '../entreno/resumen';
import type { SesionGuardada } from '../entreno/tipos';
import { formatearNumero } from '../formato';
import type { PerfilUsuario } from '../perfil';
import { diasEntre, tendenciaEn, tendenciaPeso, textoKg, type RegistroPeso } from '../peso';
import { comidasPorDia } from './semana';

export const KCAL_POR_KG = 7700; // kcal en un kg de peso corporal (aproximado)
export const DIAS_MINIMOS = 14;
export const DIAS_VENTANA = 28; // se miran hasta las últimas 4 semanas
export const PROPORCION_MINIMA_COMIDAS = 0.7;
export const PESAJES_MINIMOS = 4;
export const PASO_MAXIMO = 150; // kcal por semana, para arriba o para abajo
// Con menos días cargados que esto (o un promedio por debajo del basal) no se propone bajar: lo más probable
// es que falten comidas por cargar.
const PROPORCION_PARA_BAJAR = 0.85;
// El mismo ajuste que la meta recomendada (calorias.ts).
const AJUSTE: Record<Objetivo, number> = { bajar: -400, mantener: 0, subir: 250 };

export interface DatosMeta {
  hoy: string; // 'AAAA-MM-DD': cuenta hasta ayer (hoy está a medias)
  perfil: PerfilUsuario;
  metaActual: number; // kcal por día, sin la actividad (la actividad se suma aparte en el día)
  diario: readonly RegistroComida[];
  pesos: readonly RegistroPeso[];
  sesiones: readonly SesionGuardada[];
  totalDelDia: TotalDelDia;
}

export interface Estimacion {
  dias: number; // los días mirados
  kcalPromedio: number; // comidas, en los días cargados
  cambioKg: number; // de la tendencia en esos días
  gasto: number; // gasto real estimado por día (con la actividad)
  actividadPromedio: number; // kcal de pasos y entrenos por día, que la app suma aparte
}

export type ResultadoMeta =
  | { tipo: 'faltanDatos'; faltan: string[] }
  | { tipo: 'faltanComidas'; estimacion: Estimacion; texto: string }
  | { tipo: 'propuesta'; estimacion: Estimacion; metaActual: number; metaNueva: number; texto: string };

// El piso: nunca por debajo del basal del perfil ni del mínimo por sexo.
export function pisoSeguro(perfil: PerfilUsuario): number {
  return Math.ceil(Math.max(metabolismoBasal(perfil), MINIMO_KCAL[perfil.sexo]) / 10) * 10;
}

const redondear10 = (x: number) => Math.round(x / 10) * 10;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function estimarMeta(d: DatosMeta): ResultadoMeta {
  const ayer = restarDias(d.hoy, 1);
  const primerDato = [...d.diario.map((r) => r.dia), ...d.pesos.map((p) => p.dia)].filter((x) => x <= ayer).sort()[0];
  const inicioVentana = restarDias(ayer, DIAS_VENTANA - 1);
  const desde = primerDato && primerDato > inicioVentana ? primerDato : inicioVentana;
  const dias = primerDato ? diasEntre(desde, ayer) + 1 : 0;
  const listaDias = Array.from({ length: Math.max(0, dias) }, (_, i) => restarDias(desde, -i));
  const conComidas = comidasPorDia(d.diario, listaDias);
  const pesajes = d.pesos.filter((p) => p.dia >= desde && p.dia <= ayer);

  const faltan: string[] = [];
  if (dias < DIAS_MINIMOS) faltan.push(`${plural(DIAS_MINIMOS - Math.max(0, dias), 'día', 'días')} más de datos`);
  const minimoComidas = Math.ceil(Math.max(dias, DIAS_MINIMOS) * PROPORCION_MINIMA_COMIDAS);
  if (conComidas.length < minimoComidas) {
    faltan.push(`comidas cargadas en ${plural(minimoComidas - conComidas.length, 'día', 'días')} más`);
  }
  if (pesajes.length < PESAJES_MINIMOS) faltan.push(plural(PESAJES_MINIMOS - pesajes.length, 'pesaje más', 'pesajes más'));
  if (faltan.length > 0) return { tipo: 'faltanDatos', faltan };

  // El cambio de la tendencia desde el primer pesaje de la ventana (o el inicio, si había pesos antes).
  const puntos = tendenciaPeso(d.pesos.filter((p) => p.dia <= ayer));
  const desdePeso = puntos.some((p) => p.dia < desde) ? desde : pesajes.map((p) => p.dia).sort()[0];
  const tInicio = tendenciaEn(puntos, desdePeso)!;
  const tFin = tendenciaEn(puntos, ayer)!;
  const diasPeso = Math.max(1, diasEntre(desdePeso, ayer));
  const cambioKg = tFin - tInicio;

  const kcalPromedio = conComidas.reduce((s, c) => s + c.kcal, 0) / conComidas.length;
  const gasto = kcalPromedio - (cambioKg * KCAL_POR_KG) / diasPeso;
  const actividad =
    listaDias.reduce((s, dia) => {
      const pasos = d.totalDelDia(dia).pasos;
      return s + kcalCaminata(pasos, d.perfil.alturaCm, d.perfil.pesoKg) + kcalEntrenoDelDia(d.sesiones, dia);
    }, 0) / listaDias.length;
  const estimacion: Estimacion = {
    dias,
    kcalPromedio: Math.round(kcalPromedio),
    cambioKg: Math.round(cambioKg * 10) / 10,
    gasto: redondear10(gasto),
    actividadPromedio: Math.round(actividad),
  };

  // La meta es sin la actividad (la app la suma cada día): el gasto menos la actividad de esos días.
  const ideal = gasto - actividad + AJUSTE[d.perfil.objetivoPeso];
  const acotada = Math.min(d.metaActual + PASO_MAXIMO, Math.max(d.metaActual - PASO_MAXIMO, ideal));
  const metaNueva = redondear10(Math.max(pisoSeguro(d.perfil), acotada));

  const comio = `Comiste en promedio ${formatearNumero(estimacion.kcalPromedio)} kcal`;
  const movio =
    Math.abs(estimacion.cambioKg) < 0.1
      ? 'tu tendencia casi no se movió'
      : `tu tendencia ${estimacion.cambioKg < 0 ? 'bajó' : 'subió'} ${textoKg(Math.abs(estimacion.cambioKg))} kg`;
  const base = `${comio} y ${movio} en ${dias} días, así que tu gasto real ronda las ${formatearNumero(estimacion.gasto)} kcal.`;

  const pocoCargado =
    conComidas.length / dias < PROPORCION_PARA_BAJAR || kcalPromedio < metabolismoBasal(d.perfil);
  if (metaNueva < d.metaActual && pocoCargado) {
    return {
      tipo: 'faltanComidas',
      estimacion,
      texto:
        'Con lo cargado, la cuenta daría para bajar la meta, pero puede que falten algunas comidas por cargar. ' +
        'Si cargás casi todos los días, la estimación sale más justa.',
    };
  }
  return { tipo: 'propuesta', estimacion, metaActual: d.metaActual, metaNueva, texto: base };
}

// "Subir a 2.150 kcal (+150)", "Bajar a 1.850 kcal (−150)", "Seguir con 2.000 kcal".
export function textoPropuesta(metaActual: number, metaNueva: number): string {
  const d = metaNueva - metaActual;
  if (d === 0) return `Seguir con ${formatearNumero(metaActual)} kcal`;
  return `${d > 0 ? 'Subir' : 'Bajar'} a ${formatearNumero(metaNueva)} kcal (${d > 0 ? '+' : '−'}${formatearNumero(Math.abs(d))})`;
}
