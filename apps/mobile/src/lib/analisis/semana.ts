// Resumen semanal ("Tu semana"): lo de una semana de lunes a domingo comparado con la anterior. Todo local,
// sin IA. Son datos, no notas: nada de bien o mal. Funciones puras.
import type { TotalDelDia } from '../actividad/semana';
import { totalDelDia as aguaDelDia, type TomaAgua } from '../agua';
import { nutrientesRegistro, restarDias, type RegistroComida } from '../comida/diario';
import type { SesionGuardada } from '../entreno/tipos';
import { inicioDeSemana } from '../fechas';
import { claveDia } from '../pasosManuales';
import { cambioTendencia, redondearKg, tendenciaEn, tendenciaPeso, type RegistroPeso } from '../peso';

export const DIAS_SEMANA = 7;

export interface DatosSemana {
  diario: readonly RegistroComida[];
  sesiones: readonly SesionGuardada[];
  totalDelDia: TotalDelDia; // pasos de cada día
  tomas: readonly TomaAgua[] | null; // null: no registra el agua
  pesos: readonly RegistroPeso[] | null; // null: no quiere ver el peso en el resumen
}

export interface ResumenSemana {
  desde: string; // lunes 'AAAA-MM-DD'
  hasta: string; // domingo
  diasConComidas: number;
  kcalPromedio: number | null; // de los días con comidas cargadas
  proteinaPromedio: number | null; // g, de los mismos días
  entrenos: number;
  pasosPromedio: number; // de los 7 días
  aguaPromedioMl: number | null; // de los días con agua anotada; null si no registra o no anotó
  tendenciaKg: number | null; // al final de la semana
  cambioPesoKg: number | null; // de la tendencia en la semana; null sin pesos para comparar
}

// Los 7 días de la semana que arranca en `lunes`.
export function diasDeSemana(lunes: string): string[] {
  return Array.from({ length: DIAS_SEMANA }, (_, i) => restarDias(lunes, -i));
}

// El lunes de la última semana terminada (la de antes de la actual).
export function lunesSemanaPasada(ahora: Date): string {
  return restarDias(claveDia(inicioDeSemana(ahora)), DIAS_SEMANA);
}

export const esLunes = (ahora: Date) => ahora.getDay() === 1;

const promedio = (valores: readonly number[]) =>
  valores.length === 0 ? null : valores.reduce((s, v) => s + v, 0) / valores.length;

// Las kcal y proteína de cada día con algo cargado.
export function comidasPorDia(diario: readonly RegistroComida[], dias: readonly string[]) {
  return dias.flatMap((dia) => {
    const registros = diario.filter((r) => r.dia === dia);
    if (registros.length === 0) return [];
    const n = registros.map(nutrientesRegistro);
    return [{ dia, kcal: n.reduce((s, x) => s + x.kcal, 0), proteinas: n.reduce((s, x) => s + x.proteinas, 0) }];
  });
}

export const diaDeSesion = (s: SesionGuardada) => claveDia(new Date(s.inicio));

export function resumirSemana(lunes: string, d: DatosSemana): ResumenSemana {
  const dias = diasDeSemana(lunes);
  const hasta = dias[DIAS_SEMANA - 1];
  const conComidas = comidasPorDia(d.diario, dias);
  const kcal = promedio(conComidas.map((c) => c.kcal));
  const prote = promedio(conComidas.map((c) => c.proteinas));
  const agua = d.tomas ? dias.map((dia) => aguaDelDia(d.tomas!, dia)).filter((ml) => ml > 0) : [];
  const aguaProm = promedio(agua);
  const puntos = d.pesos ? tendenciaPeso(d.pesos.filter((p) => p.dia <= hasta)) : [];
  const tendencia = tendenciaEn(puntos, hasta);
  const cambio = cambioTendencia(puntos, hasta, DIAS_SEMANA);
  return {
    desde: lunes,
    hasta,
    diasConComidas: conComidas.length,
    kcalPromedio: kcal === null ? null : Math.round(kcal),
    proteinaPromedio: prote === null ? null : Math.round(prote),
    entrenos: d.sesiones.filter((s) => dias.includes(diaDeSesion(s))).length,
    pasosPromedio: Math.round(dias.reduce((s, dia) => s + d.totalDelDia(dia).pasos, 0) / DIAS_SEMANA),
    aguaPromedioMl: aguaProm === null ? null : Math.round(aguaProm / 10) * 10,
    tendenciaKg: tendencia === null ? null : redondearKg(tendencia),
    cambioPesoKg: cambio === null ? null : redondearKg(cambio) + 0, // + 0: sin −0
  };
}

// Si la semana tiene algo para mostrar (si no, la tarjeta de los lunes no aparece).
export const semanaConDatos = (r: ResumenSemana) =>
  r.diasConComidas > 0 || r.entrenos > 0 || r.pasosPromedio > 0 || r.aguaPromedioMl !== null || r.cambioPesoKg !== null;

// ── Textos ──

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaCorta = (dia: string) => {
  const [, m, d] = dia.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
};

// "Del 23 al 29 nov", "Del 30 nov al 6 dic".
export function textoRangoSemana(desde: string, hasta: string): string {
  const [, m1, d1] = desde.split('-').map(Number);
  const [, m2] = hasta.split('-').map(Number);
  return m1 === m2 ? `Del ${d1} al ${fechaCorta(hasta)}` : `Del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`;
}

const conSigno = (x: number, texto: string) => `${x > 0 ? '+' : '−'}${texto}`;

export interface LineaResumen {
  clave: 'kcal' | 'proteina' | 'comidas' | 'entrenos' | 'pasos' | 'agua' | 'peso';
  etiqueta: string;
  valor: string;
  comparacion: string | null; // contra la semana anterior; null si no hay con qué comparar
}

const numero = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Una diferencia contra la anterior, neutra: "+120 vs. la anterior", "igual que la anterior".
function diferencia(actual: number | null, anterior: number | null, umbral: number, texto: (x: number) => string) {
  if (actual === null || anterior === null) return null;
  const d = actual - anterior;
  if (Math.abs(d) < umbral) return 'igual que la anterior';
  return `${conSigno(d, texto(Math.abs(d)))} vs. la anterior`;
}

const kg = (x: number) => `${(Math.round(x * 10) / 10).toFixed(1).replace('.', ',')} kg`;
const litros = (ml: number) => `${String(Math.round(ml / 10) / 100).replace('.', ',')} L`;

// Las líneas de "Tu semana", en el orden en que se muestran. Lo que no hay (agua sin registrar, peso sin
// pesos o apagado) no aparece.
export function lineasResumen(actual: ResumenSemana, anterior: ResumenSemana | null): LineaResumen[] {
  const a = anterior;
  const lineas: LineaResumen[] = [];
  if (actual.kcalPromedio !== null) {
    lineas.push({
      clave: 'kcal',
      etiqueta: 'Kcal por día',
      valor: numero(actual.kcalPromedio),
      comparacion: diferencia(actual.kcalPromedio, a?.kcalPromedio ?? null, 50, numero),
    });
  }
  if (actual.proteinaPromedio !== null) {
    lineas.push({
      clave: 'proteina',
      etiqueta: 'Proteína por día',
      valor: `${actual.proteinaPromedio} g`,
      comparacion: diferencia(actual.proteinaPromedio, a?.proteinaPromedio ?? null, 5, (x) => `${Math.round(x)} g`),
    });
  }
  lineas.push({
    clave: 'comidas',
    etiqueta: 'Días con comidas',
    valor: `${actual.diasConComidas} de 7`,
    comparacion: diferencia(actual.diasConComidas, a?.diasConComidas ?? null, 1, (x) => String(x)),
  });
  lineas.push({
    clave: 'entrenos',
    etiqueta: 'Entrenamientos',
    valor: String(actual.entrenos),
    comparacion: diferencia(actual.entrenos, a?.entrenos ?? null, 1, (x) => String(x)),
  });
  lineas.push({
    clave: 'pasos',
    etiqueta: 'Pasos por día',
    valor: numero(actual.pasosPromedio),
    comparacion: diferencia(actual.pasosPromedio, a?.pasosPromedio ?? null, 250, numero),
  });
  if (actual.aguaPromedioMl !== null) {
    lineas.push({
      clave: 'agua',
      etiqueta: 'Agua por día',
      valor: litros(actual.aguaPromedioMl),
      comparacion: diferencia(actual.aguaPromedioMl, a?.aguaPromedioMl ?? null, 100, litros),
    });
  }
  if (actual.cambioPesoKg !== null) {
    lineas.push({
      clave: 'peso',
      etiqueta: 'Tendencia del peso',
      valor: Math.abs(actual.cambioPesoKg) < 0.1 ? 'sin cambios' : conSigno(actual.cambioPesoKg, kg(Math.abs(actual.cambioPesoKg))),
      comparacion: a?.cambioPesoKg != null ? `la anterior: ${Math.abs(a.cambioPesoKg) < 0.1 ? 'sin cambios' : conSigno(a.cambioPesoKg, kg(Math.abs(a.cambioPesoKg)))}` : null,
    });
  }
  return lineas;
}

// El mensaje que "Pedirle al coach que lo comente" deja escrito (no se envía solo).
export function mensajeResumenCoach(actual: ResumenSemana, anterior: ResumenSemana | null): string {
  const datos = lineasResumen(actual, anterior)
    .map((l) => `- ${l.etiqueta}: ${l.valor}${l.comparacion ? ` (${l.comparacion})` : ''}`)
    .join('\n');
  return `Mi semana (${textoRangoSemana(actual.desde, actual.hasta).toLowerCase()}):\n${datos}\n¿Me la comentás?`;
}
