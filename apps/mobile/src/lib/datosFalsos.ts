// Solo en desarrollo: un mes de datos inventados (comidas, peso, medidas, agua, entrenos y pasos)
// para probar Tu semana, la meta adaptativa, el progreso de fuerza, los récords, etc.
// Nunca pisa lo cargado de verdad: solo completa los días que no tienen nada de ese tipo, y todo
// lo inventado lleva el id con PREFIJO_FALSO para poder sacarlo después sin tocar lo real.
import type { RegistroDia } from './actividad/historial';
import type { TomaAgua } from './agua';
import { ALIMENTOS_CASEROS } from './comida/alimentos';
import type { Comida, RegistroComida } from './comida/diario';
import { kcalEntreno } from './entreno/resumen';
import type { EjercicioHecho, SesionGuardada } from './entreno/tipos';
import { aleatorio, hashTexto } from './estilo/textura';
import { sumarDias } from './fechas';
import { estimarGrasa, type MedicionCuerpo } from './grasaCorporal';
import { claveDia } from './pasosManuales';
import type { PerfilUsuario } from './perfil';
import type { RegistroPeso } from './peso';

export const PREFIJO_FALSO = 'falso-';
export const DIAS_FALSOS = 30;

export interface DatosApp {
  comidas: RegistroComida[];
  pesos: RegistroPeso[];
  mediciones: MedicionCuerpo[];
  agua: TomaAgua[];
  sesiones: SesionGuardada[];
  actividad: RegistroDia[];
}

// Menús de un día: [comida, id casero, gramos]. Se elige uno por día y se varían los gramos.
type Plato = [Comida, string, number];
const MENUS: Plato[][] = [
  [['desayuno', 'cafe-con-leche', 250], ['desayuno', 'tostadas', 60], ['almuerzo', 'milanesa-pollo-horno', 200], ['almuerzo', 'pure', 200], ['merienda', 'yogur-griego', 170], ['merienda', 'banana', 120], ['cena', 'fideos-tuco-carne', 350]],
  [['desayuno', 'avena', 50], ['desayuno', 'leche-descremada', 250], ['almuerzo', 'pechuga-plancha', 180], ['almuerzo', 'arroz', 200], ['almuerzo', 'tomate', 120], ['merienda', 'mate-cocido-leche', 250], ['merienda', 'tostadas-integral', 50], ['cena', 'tarta-verdura', 250]],
  [['desayuno', 'cafe-con-leche', 250], ['desayuno', 'medialuna-manteca', 80], ['almuerzo', 'bife', 220], ['almuerzo', 'papas-fritas', 150], ['merienda', 'manzana', 180], ['cena', 'empanada-carne', 240], ['snacks', 'alfajor-chocolate', 50]],
  [['desayuno', 'yogur-entero', 200], ['desayuno', 'avena', 40], ['almuerzo', 'guiso-lentejas', 400], ['merienda', 'cafe-con-leche', 250], ['merienda', 'pan-frances', 60], ['cena', 'merluza-horno', 200], ['cena', 'calabaza', 200]],
  [['desayuno', 'tostadas', 60], ['desayuno', 'queso-crema', 30], ['almuerzo', 'fideos', 300], ['almuerzo', 'queso-rallado', 20], ['merienda', 'yogur-frutado', 190], ['cena', 'pizza-muzzarella', 350], ['snacks', 'almendras', 30]],
  [['desayuno', 'revuelto', 150], ['desayuno', 'pan-lactal', 50], ['almuerzo', 'pollo-horno-sin-piel', 220], ['almuerzo', 'batata', 200], ['merienda', 'banana', 120], ['merienda', 'mani-pasta', 20], ['cena', 'hamburguesa-carne', 150], ['cena', 'pan-hamburguesa', 70]],
];

// Push / pull / piernas: [id, kg inicial, reps]. El peso sube de a poco a lo largo del mes.
type Ejercicio = [string, number | null, number];
const RUTINAS: { nombre: string; ejercicios: Ejercicio[] }[] = [
  { nombre: 'Empuje', ejercicios: [['press-banca-barra', 50, 8], ['press-militar-mancuernas', 14, 10], ['elevaciones-laterales', 8, 12], ['fondos-en-banco', null, 12]] },
  { nombre: 'Tirón', ejercicios: [['remo-barra', 45, 8], ['jalon-al-pecho', 40, 10], ['curl-martillo', 12, 10], ['face-pull', 15, 12]] },
  { nombre: 'Piernas', ejercicios: [['sentadilla-barra', 60, 8], ['peso-muerto-rumano-mancuernas', 20, 10], ['prensa', 100, 12], ['elevacion-talones', null, 15]] },
];

const DIAS_ENTRENO = new Set([1, 3, 5]); // lunes, miércoles y viernes

export function generarDatosFalsos(perfil: PerfilUsuario, ahora: Date, dias = DIAS_FALSOS): DatosApp {
  const r = aleatorio(hashTexto(`datos-falsos|${perfil.nombre}`));
  const entre = (min: number, max: number) => min + r() * (max - min);
  const alimentos = new Map(ALIMENTOS_CASEROS.map((a) => [a.id, a]));
  const datos: DatosApp = { comidas: [], pesos: [], mediciones: [], agua: [], sesiones: [], actividad: [] };

  // El peso arranca un poco más arriba (o abajo) del actual y va hacia él, con el ruido de cada día.
  const sentido = perfil.objetivoPeso === 'bajar' ? 1 : perfil.objetivoPeso === 'subir' ? -1 : 0;
  const pesoInicial = perfil.pesoKg + sentido * 1.6;
  let entrenos = 0;

  for (let i = dias; i >= 1; i--) {
    const fecha = sumarDias(ahora, -i);
    const dia = claveDia(fecha);
    const a = (h: number, m = 0) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), h, m).toISOString();
    const avance = 1 - i / dias;

    // Comidas: un menú, con los gramos un poco distintos cada día. Algún día suelto sin anotar.
    if (r() > 0.08) {
      const menu = MENUS[Math.floor(r() * MENUS.length)];
      menu.forEach(([comida, id, gramos], k) => {
        const alimento = alimentos.get(`casera:${id}`);
        if (!alimento) return;
        datos.comidas.push({
          id: `${PREFIJO_FALSO}comida-${dia}-${k}`,
          dia,
          comida,
          alimento,
          cantidad: { modo: 'gramos', gramos: Math.round(gramos * entre(0.85, 1.2)) },
          creado: a(8 + k * 2),
        });
      });
    }

    // Peso: casi todos los días, a la mañana.
    if (r() > 0.15) {
      const kg = pesoInicial - sentido * 1.6 * avance + entre(-0.45, 0.45);
      datos.pesos.push({ id: `${PREFIJO_FALSO}peso-${dia}`, dia, medido: a(7, 30), kg: Math.round(kg * 10) / 10, origen: 'app' });
    }

    // Medidas: una por semana; la cintura baja un poco.
    if (i % 7 === 0) {
      const medidas = {
        cuelloCm: Math.round(entre(37.5, 38.5) * 10) / 10,
        cinturaCm: Math.round((perfil.sexo === 'mujer' ? 76 : 88) - 2 * avance + entre(-0.4, 0.4)),
        caderaCm: perfil.sexo === 'mujer' ? 98 : undefined,
      };
      const grasa = estimarGrasa({ sexo: perfil.sexo, alturaCm: perfil.alturaCm, edad: perfil.edad, pesoKg: perfil.pesoKg }, medidas);
      datos.mediciones.push({
        id: `${PREFIJO_FALSO}medida-${dia}`,
        dia,
        medido: a(7, 45),
        sexo: perfil.sexo,
        alturaCm: perfil.alturaCm,
        edad: perfil.edad,
        pesoKg: perfil.pesoKg,
        ...medidas,
        porcentaje: Math.round(grasa.porcentaje * 10) / 10,
        margen: Math.round(grasa.margen * 10) / 10,
      });
    }

    // Agua: entre 4 y 9 vasos.
    const vasos = 4 + Math.floor(r() * 6);
    for (let k = 0; k < vasos; k++) {
      datos.agua.push({ id: `${PREFIJO_FALSO}agua-${dia}-${k}`, dia, ml: 250, creado: a(9 + k), origen: 'app' });
    }

    // Pasos y minutos activos, como si los hubiera contado el celu.
    const pasos = Math.round(entre(4000, 12500));
    datos.actividad.push({ dia, pasos, minutos: Math.round(pasos / 110 + entre(0, 15)), conSensor: true });

    // Entrenos: lunes, miércoles y viernes (a veces se saltea uno), rotando la rutina.
    if (DIAS_ENTRENO.has(fecha.getDay()) && r() > 0.1) {
      const rutina = RUTINAS[entrenos % RUTINAS.length];
      const semana = Math.floor(entrenos / RUTINAS.length);
      entrenos++;
      const ejercicios: EjercicioHecho[] = rutina.ejercicios.map(([ejercicioId, kg0, reps]) => ({
        ejercicioId,
        rango: { min: reps - 2, max: reps },
        seriesTotales: 3,
        series: Array.from({ length: 3 }, (_, s) => ({
          kg: kg0 === null ? null : kg0 + semana * 2.5,
          reps: Math.max(reps - 2, reps - s - (r() < 0.3 ? 1 : 0)),
          repsObjetivo: reps,
        })),
      }));
      const inicio = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 19, 0);
      const duracion = Math.round(entre(50, 70)) * 60_000;
      datos.sesiones.push({
        id: `${PREFIJO_FALSO}sesion-${dia}`,
        nombre: rutina.nombre,
        inicio: inicio.toISOString(),
        fin: new Date(inicio.getTime() + duracion).toISOString(),
        ejercicios,
        kcal: kcalEntreno(perfil.pesoKg, duracion),
      });
    }
  }
  return datos;
}

// Suma los inventados solo en los días que no tienen nada de ese tipo. Devuelve también los
// días de actividad que se inventaron (el historial de pasos no tiene id para marcarlo).
export function sumarDatosFalsos(reales: DatosApp, falsos: DatosApp): { datos: DatosApp; diasActividad: string[] } {
  const completar = <T extends { dia: string }>(lista: T[], extra: T[]) => {
    const conDatos = new Set(lista.map((x) => x.dia));
    return [...lista, ...extra.filter((x) => !conDatos.has(x.dia))];
  };
  const diaSesion = (s: SesionGuardada) => claveDia(new Date(s.inicio));
  const diasConSesion = new Set(reales.sesiones.map(diaSesion));
  const diasConActividad = new Set(reales.actividad.map((d) => d.dia));
  const actividadNueva = falsos.actividad.filter((d) => !diasConActividad.has(d.dia));
  const porFecha = <T extends { inicio: string }>(a: T, b: T) => a.inicio.localeCompare(b.inicio);
  return {
    datos: {
      comidas: completar(reales.comidas, falsos.comidas),
      pesos: completar(reales.pesos, falsos.pesos).sort((a, b) => a.dia.localeCompare(b.dia)),
      mediciones: completar(reales.mediciones, falsos.mediciones).sort((a, b) => a.dia.localeCompare(b.dia)),
      agua: completar(reales.agua, falsos.agua),
      sesiones: [...reales.sesiones, ...falsos.sesiones.filter((s) => !diasConSesion.has(diaSesion(s)))].sort(porFecha),
      actividad: [...reales.actividad, ...actividadNueva].sort((a, b) => a.dia.localeCompare(b.dia)),
    },
    diasActividad: actividadNueva.map((d) => d.dia),
  };
}

// Saca todo lo inventado y deja lo real como estaba.
export function quitarDatosFalsos(datos: DatosApp, diasActividad: readonly string[]): DatosApp {
  const real = <T extends { id: string }>(lista: T[]) => lista.filter((x) => !x.id.startsWith(PREFIJO_FALSO));
  const inventados = new Set(diasActividad);
  return {
    comidas: real(datos.comidas),
    pesos: real(datos.pesos),
    mediciones: real(datos.mediciones),
    agua: real(datos.agua),
    sesiones: real(datos.sesiones),
    actividad: datos.actividad.filter((d) => !inventados.has(d.dia)),
  };
}
