// Registro de peso con tendencia. El peso de un día sube y baja por el agua, la sal o la hora: la tendencia
// (una media móvil exponencial, como The Hacker's Diet, Happy Scale o MacroFactor) muestra hacia dónde va.
// Todo lo de este archivo son funciones puras; el guardado está en almacenamiento.ts.
//
// El formato sirve para sincronizar más adelante con Apple Health (BodyMass: kg con fecha y hora) y Health
// Connect (WeightRecord: time y mass): cada registro tiene cuándo se midió, de dónde viene y, si vino de
// afuera, su id allá (para no duplicarlo).
import { formatearNumero } from './formato';
import { LIMITES, metasNutricion, type PerfilUsuario } from './perfil';

export const ORIGENES_PESO = ['app', 'apple-health', 'health-connect'] as const;
export type OrigenPeso = (typeof ORIGENES_PESO)[number];

export interface RegistroPeso {
  id: string;
  dia: string; // 'AAAA-MM-DD' en hora local: uno por día
  medido: string; // ISO, cuándo se midió (o se anotó)
  kg: number; // con un decimal
  origen: OrigenPeso;
  idExterno?: string; // el id en Apple Health o Health Connect
  modificado?: string; // ISO: la última vez que se cambió (para juntar la copia en la nube)
}

export interface PuntoPeso {
  dia: string;
  kg: number;
  tendencia: number;
}

// Cuánto pesa el peso de cada día en la tendencia (por día: si faltan días, se ajusta).
export const ALFA_TENDENCIA = 0.1;

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export const redondearKg = (kg: number) => Math.round(kg * 10) / 10;

// "78,4" o "78.4" → 78.4; null si no es un número o está fuera de 30–300 kg.
export function leerKg(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d+)?$/.test(limpio)) return null;
  const kg = redondearKg(Number(limpio));
  return kg >= LIMITES.pesoKg.min && kg <= LIMITES.pesoKg.max ? kg : null;
}

// 78.4 → "78,4"; 78 → "78,0".
export const textoKg = (kg: number) => redondearKg(kg).toFixed(1).replace('.', ',');

// Días entre dos 'AAAA-MM-DD' (b − a).
export function diasEntre(a: string, b: string): number {
  const utc = (dia: string) => {
    const [an, m, d] = dia.split('-').map(Number);
    return Date.UTC(an, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

const ordenar = (registros: RegistroPeso[]) => registros.sort((a, b) => a.dia.localeCompare(b.dia));

export interface NuevoPeso {
  kg: number;
  dia: string;
  medido: string;
  origen?: OrigenPeso;
  idExterno?: string;
}

// Anota un peso. Si ese día ya tenía uno, lo reemplaza (con el mismo id). Ordenados por día.
export function anotarPeso(registros: readonly RegistroPeso[], nuevo: NuevoPeso, id: string): RegistroPeso[] {
  const anterior = registros.find((r) => r.dia === nuevo.dia);
  const registro: RegistroPeso = {
    id: anterior?.id ?? id,
    dia: nuevo.dia,
    medido: nuevo.medido,
    kg: redondearKg(nuevo.kg),
    origen: nuevo.origen ?? 'app',
    ...(nuevo.idExterno && { idExterno: nuevo.idExterno }),
  };
  return ordenar([...registros.filter((r) => r.dia !== nuevo.dia), registro]);
}

// Para qué día se anota: hoy por defecto, o uno anterior elegido en el calendario (nunca uno futuro). Hasta 2
// años atrás, para no cargar por error una fecha de hace décadas.
export const DIAS_ATRAS_PARA_ANOTAR = 730;

export function primerDiaParaAnotar(hoy: string): string {
  const [a, m, d] = hoy.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - DIAS_ATRAS_PARA_ANOTAR)).toISOString().slice(0, 10);
}

// El momento de una pesada de ese día ('AAAA-MM-DD'): el día elegido, a la hora de ahora (en hora local).
export function momentoParaAnotar(ahora: Date, dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number);
  const momento = new Date(ahora);
  momento.setFullYear(a, m - 1, d);
  return momento;
}

// Un peso que vino de afuera (Apple Salud) y el usuario corrige pasa a ser suyo: ya no es el de allá.
export function editarPeso(registros: readonly RegistroPeso[], id: string, kg: number): RegistroPeso[] {
  return registros.map((r) => {
    if (r.id !== id) return r;
    if (r.origen === 'app') return { ...r, kg: redondearKg(kg) };
    const { idExterno: _, ...resto } = r;
    return { ...resto, kg: redondearKg(kg), origen: 'app' };
  });
}

export function borrarPeso(registros: readonly RegistroPeso[], id: string): RegistroPeso[] {
  return registros.filter((r) => r.id !== id);
}

// La tendencia de cada día con peso: empieza en el primer peso y cada peso nuevo la acerca un 10 %. Si
// pasaron varios días sin pesarse, la acerca como si se hubiera pesado esos días (1 − 0,9^días), así un hueco
// no la deja congelada.
export function tendenciaPeso(registros: readonly RegistroPeso[]): PuntoPeso[] {
  const puntos: PuntoPeso[] = [];
  for (const r of ordenar([...registros])) {
    const anterior = puntos[puntos.length - 1];
    if (!anterior) {
      puntos.push({ dia: r.dia, kg: r.kg, tendencia: r.kg });
      continue;
    }
    const dias = Math.max(1, diasEntre(anterior.dia, r.dia));
    const peso = 1 - (1 - ALFA_TENDENCIA) ** dias;
    puntos.push({ dia: r.dia, kg: r.kg, tendencia: anterior.tendencia + peso * (r.kg - anterior.tendencia) });
  }
  return puntos;
}

// La tendencia en un día: entre dos pesos, interpolada; después del último, la del último. Antes del primero
// no hay (null).
export function tendenciaEn(puntos: readonly PuntoPeso[], dia: string): number | null {
  if (puntos.length === 0 || dia < puntos[0].dia) return null;
  for (let i = puntos.length - 1; i >= 0; i--) {
    const p = puntos[i];
    if (p.dia <= dia) {
      const siguiente = puntos[i + 1];
      if (!siguiente || p.dia === dia) return p.tendencia;
      const t = diasEntre(p.dia, dia) / diasEntre(p.dia, siguiente.dia);
      return p.tendencia + t * (siguiente.tendencia - p.tendencia);
    }
  }
  return null;
}

// Cuánto cambió la tendencia en los últimos `dias` hasta hoy. null si no hay pesos de antes de eso (no se
// puede saber) o ninguno en ese período.
export function cambioTendencia(puntos: readonly PuntoPeso[], hoy: string, dias: number): number | null {
  const desde = restar(hoy, dias);
  const antes = tendenciaEn(puntos, desde);
  const ahora = tendenciaEn(puntos, hoy);
  if (antes === null || ahora === null || !puntos.some((p) => p.dia > desde && p.dia <= hoy)) return null;
  return ahora - antes;
}

function restar(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10);
}

// "−0,4 kg", "+0,3 kg" o "sin cambios" (menos de 0,1 kg). Sin juicio: ni bien ni mal.
export function textoCambio(kg: number): string {
  const redondeado = redondearKg(kg);
  if (redondeado === 0) return 'sin cambios';
  return `${redondeado > 0 ? '+' : '−'}${textoKg(Math.abs(redondeado))} kg`;
}

// Lo que muestra la tarjeta de Inicio: la tendencia y cuánto cambió en la semana (null si no se sabe).
export function resumenPeso(registros: readonly RegistroPeso[], hoy: string) {
  const puntos = tendenciaPeso(registros);
  const ultimo = puntos[puntos.length - 1];
  return { tendencia: ultimo?.tendencia ?? null, cambioSemana: cambioTendencia(puntos, hoy, 7) };
}

// Si al anotar este peso conviene ofrecer actualizar el del perfil (que se usa para el objetivo de kcal): si
// es el más reciente y es distinto. Sólo se ofrece; se cambia si el usuario confirma.
export function ofrecerActualizarPerfil(registros: readonly RegistroPeso[], dia: string, pesoPerfil: number): boolean {
  const ultimo = registros.reduce<RegistroPeso | null>((u, r) => (!u || r.dia > u.dia ? r : u), null);
  return !!ultimo && ultimo.dia === dia && redondearKg(ultimo.kg) !== redondearKg(pesoPerfil);
}

// Lo que se pregunta antes de actualizar el peso del perfil: qué cambia en el objetivo. Si las kcal las eligió
// el usuario, no cambian (sólo la meta de proteína, que va por kg).
export function mensajeActualizarPerfil(perfil: PerfilUsuario, kg: number): string {
  const antes = metasNutricion(perfil);
  const despues = metasNutricion({ ...perfil, pesoKg: redondearKg(kg) });
  const desde = `Tu perfil dice ${textoKg(perfil.pesoKg)} kg.`;
  if (perfil.kcalPersonalizadas !== null) {
    return antes.proteinas === despues.proteinas
      ? `${desde} Tu objetivo de kcal no cambia: lo elegiste vos.`
      : `${desde} Tu objetivo de kcal no cambia (lo elegiste vos); la proteína pasa de ${antes.proteinas} a ${despues.proteinas} g.`;
  }
  return antes.kcal === despues.kcal
    ? `${desde} Tu objetivo sigue en ${formatearNumero(antes.kcal)} kcal.`
    : `${desde} Tu objetivo pasa de ${formatearNumero(antes.kcal)} a ${formatearNumero(despues.kcal)} kcal.`;
}

export function leerPesosGuardados(datos: unknown): RegistroPeso[] {
  if (!Array.isArray(datos)) return [];
  const validos = datos.filter(
    (r): r is RegistroPeso =>
      !!r &&
      typeof r === 'object' &&
      typeof r.id === 'string' &&
      typeof r.dia === 'string' &&
      DIA.test(r.dia) &&
      typeof r.medido === 'string' &&
      !Number.isNaN(Date.parse(r.medido)) &&
      typeof r.kg === 'number' &&
      r.kg >= LIMITES.pesoKg.min &&
      r.kg <= LIMITES.pesoKg.max &&
      (ORIGENES_PESO as readonly unknown[]).includes(r.origen) &&
      (r.idExterno === undefined || typeof r.idExterno === 'string'),
  );
  // Uno por día: si hubiera repetidos, queda el último medido.
  const porDia = new Map<string, RegistroPeso>();
  for (const r of validos) {
    const otro = porDia.get(r.dia);
    if (!otro || r.medido > otro.medido) porDia.set(r.dia, r);
  }
  return ordenar([...porDia.values()]);
}
