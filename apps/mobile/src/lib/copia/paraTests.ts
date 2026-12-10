// Datos de ejemplo para los tests de la copia: un mes de todo, con los mismos validadores que usa la app.
import { leerAguaGuardada } from '../agua';
import { leerDiarioGuardado } from '../comida/diario';
import { CONFIGURACION_POR_DEFECTO } from '../configuracion';
import { generarDatosFalsos } from '../datosFalsos';
import { leerSesionesGuardadas } from '../entreno/historial';
import { leerMedicionesGuardadas } from '../grasaCorporal';
import { leerPesosGuardados } from '../peso';
import type { PerfilUsuario } from '../perfil';
import type { DatosCopiables } from './secciones';

export const PERFIL_EJEMPLO: PerfilUsuario = {
  nombre: 'Ana',
  sexo: 'mujer',
  edad: 30,
  alturaCm: 165,
  pesoKg: 62,
  objetivoPeso: 'mantener',
  objetivo: 'hipertrofia',
  diasEntrenoPorSemana: 3,
  nivel: null,
  lugar: null,
  kcalPersonalizadas: null,
  esPremium: false,
};

export const HOY_EJEMPLO = '2026-12-07';

// Un mes de comidas, pesos, medidas, agua y entrenos, como quedan guardados en el celu (pasados por los
// validadores del almacenamiento).
export function datosDeEjemplo(): DatosCopiables {
  const d = generarDatosFalsos(PERFIL_EJEMPLO, new Date(2026, 11, 7, 12, 0));
  return {
    perfil: PERFIL_EJEMPLO,
    config: { ...CONFIGURACION_POR_DEFECTO, metaPasos: 8000 },
    rutinas: [],
    entrenos: leerSesionesGuardadas(d.sesiones),
    pesos: leerPesosGuardados(d.pesos),
    medidas: leerMedicionesGuardadas(d.mediciones),
    agua: leerAguaGuardada(d.agua),
    pasos: [],
    propios: [],
    favoritos: [],
    comidas: leerDiarioGuardado(JSON.parse(JSON.stringify(d.comidas))),
  };
}

export const vacios = (): DatosCopiables => ({
  perfil: null,
  config: { ...CONFIGURACION_POR_DEFECTO },
  rutinas: [],
  entrenos: [],
  pesos: [],
  medidas: [],
  agua: [],
  pasos: [],
  propios: [],
  favoritos: [],
  comidas: [],
});
