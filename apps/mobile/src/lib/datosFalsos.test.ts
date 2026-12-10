import { leerHistorialGuardado } from './actividad/historial';
import { leerAguaGuardada } from './agua';
import { leerDiarioGuardado } from './comida/diario';
import { generarDatosFalsos, PREFIJO_FALSO, quitarDatosFalsos, sumarDatosFalsos, type DatosApp } from './datosFalsos';
import { buscarEjercicioPorId } from '../data/ejercicios';
import { leerSesionesGuardadas } from './entreno/historial';
import { leerMedicionesGuardadas } from './grasaCorporal';
import type { PerfilUsuario } from './perfil';
import { leerPesosGuardados } from './peso';

const perfil: PerfilUsuario = {
  nombre: 'Juan',
  sexo: 'hombre',
  edad: 30,
  alturaCm: 180,
  pesoKg: 80,
  objetivoPeso: 'bajar',
  objetivo: 'hipertrofia',
  diasEntrenoPorSemana: 3,
  nivel: null,
  lugar: null,
  kcalPersonalizadas: null,
  esPremium: false,
};
const AHORA = new Date(2026, 11, 7, 12, 0);
const vacio: DatosApp = { comidas: [], pesos: [], mediciones: [], agua: [], sesiones: [], actividad: [] };
const ida = (x: unknown) => JSON.parse(JSON.stringify(x));

test('un mes de todo, y pasa entero por las validaciones al leerlo del celu', () => {
  const d = generarDatosFalsos(perfil, AHORA);
  expect(d.actividad).toHaveLength(30);
  expect(d.sesiones.length).toBeGreaterThanOrEqual(10);
  expect(d.pesos.length).toBeGreaterThanOrEqual(20);
  expect(d.mediciones.length).toBe(4);
  expect(d.comidas.length).toBeGreaterThan(100);
  // Lo que se guarda y se vuelve a leer no pierde nada (si un validador lo descartara, el botón no haría nada).
  expect(leerDiarioGuardado(ida(d.comidas))).toHaveLength(d.comidas.length);
  expect(leerPesosGuardados(ida(d.pesos))).toHaveLength(d.pesos.length);
  expect(leerMedicionesGuardadas(ida(d.mediciones))).toHaveLength(d.mediciones.length);
  expect(leerAguaGuardada(ida(d.agua))).toHaveLength(d.agua.length);
  expect(leerSesionesGuardadas(ida(d.sesiones))).toHaveLength(d.sesiones.length);
  expect(leerHistorialGuardado(ida(d.actividad))).toHaveLength(d.actividad.length);
});

test('todo es de antes de hoy y los ejercicios existen en el catálogo', () => {
  const d = generarDatosFalsos(perfil, AHORA);
  expect([...d.comidas, ...d.pesos, ...d.actividad].every((x) => x.dia < '2026-12-07')).toBe(true);
  for (const s of d.sesiones) for (const e of s.ejercicios) expect(buscarEjercicioPorId(e.ejercicioId)).toBeDefined();
});

test('el peso de los entrenos sube a lo largo del mes (para ver progreso y récords)', () => {
  const banca = generarDatosFalsos(perfil, AHORA)
    .sesiones.flatMap((s) => s.ejercicios)
    .filter((e) => e.ejercicioId === 'press-banca-barra')
    .map((e) => e.series[0].kg ?? 0);
  expect(banca[banca.length - 1]).toBeGreaterThan(banca[0]);
});

test('no pisa lo real: solo completa los días que no tienen nada de ese tipo', () => {
  const falsos = generarDatosFalsos(perfil, AHORA);
  const diaReal = falsos.pesos[0].dia;
  const reales: DatosApp = {
    ...vacio,
    pesos: [{ id: 'real', dia: diaReal, medido: '2026-11-10T10:00:00.000Z', kg: 81.2, origen: 'app' }],
    actividad: [{ dia: falsos.actividad[0].dia, pasos: 3000, minutos: 20, conSensor: true }],
  };
  const { datos, diasActividad } = sumarDatosFalsos(reales, falsos);
  expect(datos.pesos.filter((p) => p.dia === diaReal)).toEqual(reales.pesos);
  expect(datos.actividad.find((a) => a.dia === falsos.actividad[0].dia)?.pasos).toBe(3000);
  expect(diasActividad).not.toContain(falsos.actividad[0].dia);
  expect(diasActividad).toHaveLength(29);
});

test('quitar deja exactamente lo real', () => {
  const reales: DatosApp = {
    ...vacio,
    pesos: [{ id: 'real', dia: '2026-11-20', medido: '2026-11-20T10:00:00.000Z', kg: 81.2, origen: 'app' }],
    actividad: [{ dia: '2026-11-20', pasos: 3000, minutos: 20, conSensor: true }],
  };
  const { datos, diasActividad } = sumarDatosFalsos(reales, generarDatosFalsos(perfil, AHORA));
  const limpio = quitarDatosFalsos(datos, diasActividad);
  expect(limpio).toEqual(reales);
  expect(JSON.stringify(limpio)).not.toContain(PREFIJO_FALSO);
});
