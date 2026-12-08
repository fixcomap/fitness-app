// Guardado en el celu con AsyncStorage. Lo que se lee pasa siempre por las
// funciones de validación, así un dato corrupto no rompe la app.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { leerHistorialGuardado, type RegistroDia } from './actividad/historial';
import { esIdDispositivo, nuevoIdDispositivo } from './api';
import { leerChatGuardado, type MensajeGuardado } from './coach/chat';
import { leerConsejosGuardados, type ConsejoGuardado } from './coach/consejo';
import type { Alimento } from './comida/alimentos';
import { leerDiarioGuardado, type RegistroComida } from './comida/diario';
import { leerFavoritosGuardados } from './comida/favoritos';
import { leerProductosGuardados } from './comida/openFoodFacts';
import { leerPropiosGuardados } from './comida/propios';
import { leerAguaGuardada, type TomaAgua } from './agua';
import { configuracionUsuarioNuevo, leerConfiguracion, type Configuracion } from './configuracion';
import { leerMedicionesGuardadas, type MedicionCuerpo } from './grasaCorporal';
import { leerEstimacionesFoto, type EstimacionFoto } from './grasaFoto';
import { leerPerfilGuardado, type PerfilUsuario } from './perfil';
import { leerPesosGuardados, type RegistroPeso } from './peso';
import { leerArmadaGuardada, leerEnCursoGuardada, leerSesionesGuardadas } from './entreno/historial';
import { leerRutinasGuardadas, type Rutina } from './entreno/rutinas';
import type { SesionArmada, SesionEnCurso, SesionGuardada } from './entreno/tipos';
import { leerCargasGuardadas, type CargaPasos } from './pasosManuales';
import { leerDescartados } from './salud/pesoSalud';
import { leerReportesGuardados, type VideoReportado } from './videosReportados';
import { avisarCambio } from './copia/cambios';
import { sellarLista, sellarObjeto } from './modificado';

const CLAVE_CARGAS = 'pasosManuales:v1';
const CLAVE_CONFIGURACION = 'configuracion:v1';
const CLAVE_HISTORIAL = 'historialActividad:v1';
const CLAVE_VIDEOS_REPORTADOS = 'videosReportados:v1';
const CLAVE_SESION_ARMADA = 'sesionArmada:v1';
const CLAVE_SESION_EN_CURSO = 'sesionEnCurso:v1';
const CLAVE_HISTORIAL_ENTRENO = 'historialEntreno:v1';
const CLAVE_RUTINAS = 'rutinas:v1';
const CLAVE_PERFIL = 'perfil:v1';
const CLAVE_DIARIO_COMIDAS = 'diarioComidas:v1';
const CLAVE_PRODUCTOS_OFF = 'productosOff:v1';
const CLAVE_ALIMENTOS_PROPIOS = 'alimentosPropios:v1';
const CLAVE_FAVORITOS = 'alimentosFavoritos:v1';
const CLAVE_DISPOSITIVO = 'dispositivo:v1';
const CLAVE_CHAT_COACH = 'chatCoach:v1';
const CLAVE_DESBLOQUEO_DEV = 'coachDesbloqueoDev:v1';
const CLAVE_CONSEJOS_COACH = 'consejosCoach:v1';
const CLAVE_PERMISO_SALUD_PEDIDO = 'permisoSaludPedido:v1';
const CLAVE_PESOS = 'pesos:v1';
const CLAVE_PESOS_SALUD_DESCARTADOS = 'pesosSaludDescartados:v1';
const CLAVE_MEDICIONES = 'medicionesCuerpo:v1';
// La grasa con foto: solo el rango y la fecha (las fotos no se guardan). De este celu: no va a la copia.
const CLAVE_GRASA_FOTO = 'grasaFoto:v1';
const CLAVE_AGUA = 'agua:v1';
const CLAVE_DIAS_ACTIVIDAD_FALSOS = 'diasActividadFalsos:v1';
const CLAVE_COPIA = 'copia:v1';

async function leerJson(clave: string): Promise<unknown> {
  try {
    const texto = await AsyncStorage.getItem(clave);
    return texto === null ? null : JSON.parse(texto);
  } catch {
    return null;
  }
}

// Lo que va a la copia en la nube se guarda con la fecha de modificación de cada registro (ver modificado.ts):
// se compara con lo que había guardado.
async function guardarConFechas<T extends { id: string }>(clave: string, lista: readonly T[]): Promise<void> {
  const sellada = sellarLista(await leerJson(clave), lista, new Date().toISOString());
  await AsyncStorage.setItem(clave, JSON.stringify(sellada));
  avisarCambio();
}

export async function leerCargas(): Promise<CargaPasos[]> {
  return leerCargasGuardadas(await leerJson(CLAVE_CARGAS));
}

export async function guardarCargas(cargas: readonly CargaPasos[]): Promise<void> {
  await guardarConFechas(CLAVE_CARGAS, cargas);
}

export async function leerConfiguracionGuardada(): Promise<Configuracion> {
  return leerConfiguracion(await leerJson(CLAVE_CONFIGURACION));
}

// Al terminar el onboarding por primera vez: la configuración de un usuario nuevo (el agua, apagada).
export async function prepararConfiguracionNueva(): Promise<void> {
  await guardarConfiguracion(configuracionUsuarioNuevo(await leerJson(CLAVE_CONFIGURACION)));
}

export async function guardarConfiguracion(config: Configuracion): Promise<void> {
  const sellado = sellarObjeto(await leerJson(CLAVE_CONFIGURACION), config, new Date().toISOString());
  await AsyncStorage.setItem(CLAVE_CONFIGURACION, JSON.stringify(sellado));
  avisarCambio();
}

export async function leerHistorial(): Promise<RegistroDia[]> {
  return leerHistorialGuardado(await leerJson(CLAVE_HISTORIAL));
}

export async function guardarHistorial(historial: readonly RegistroDia[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
}

export async function leerVideosReportados(): Promise<VideoReportado[]> {
  return leerReportesGuardados(await leerJson(CLAVE_VIDEOS_REPORTADOS));
}

export async function guardarVideosReportados(reportes: readonly VideoReportado[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_VIDEOS_REPORTADOS, JSON.stringify(reportes));
}

export async function leerSesionArmada(): Promise<SesionArmada | null> {
  return leerArmadaGuardada(await leerJson(CLAVE_SESION_ARMADA));
}

export async function guardarSesionArmada(armada: SesionArmada): Promise<void> {
  await AsyncStorage.setItem(CLAVE_SESION_ARMADA, JSON.stringify(armada));
}

export async function leerSesionEnCurso(): Promise<SesionEnCurso | null> {
  return leerEnCursoGuardada(await leerJson(CLAVE_SESION_EN_CURSO));
}

// null borra la sesión en curso (se terminó o se descartó).
export async function guardarSesionEnCurso(sesion: SesionEnCurso | null): Promise<void> {
  if (sesion === null) await AsyncStorage.removeItem(CLAVE_SESION_EN_CURSO);
  else await AsyncStorage.setItem(CLAVE_SESION_EN_CURSO, JSON.stringify(sesion));
}

export async function leerHistorialEntreno(): Promise<SesionGuardada[]> {
  return leerSesionesGuardadas(await leerJson(CLAVE_HISTORIAL_ENTRENO));
}

export async function guardarHistorialEntreno(historial: readonly SesionGuardada[]): Promise<void> {
  await guardarConFechas(CLAVE_HISTORIAL_ENTRENO, historial);
}

// null si todavía no hay perfil (primera vez) o el guardado no es válido.
export async function leerPerfil(): Promise<PerfilUsuario | null> {
  return leerPerfilGuardado(await leerJson(CLAVE_PERFIL));
}

export async function guardarPerfil(perfil: PerfilUsuario): Promise<void> {
  const sellado = sellarObjeto(await leerJson(CLAVE_PERFIL), perfil, new Date().toISOString());
  await AsyncStorage.setItem(CLAVE_PERFIL, JSON.stringify(sellado));
  avisarCambio();
}

export async function leerRutinas(): Promise<Rutina[]> {
  return leerRutinasGuardadas(await leerJson(CLAVE_RUTINAS));
}

export async function guardarRutinas(rutinas: readonly Rutina[]): Promise<void> {
  await guardarConFechas(CLAVE_RUTINAS, rutinas);
}

export async function leerDiarioComidas(): Promise<RegistroComida[]> {
  return leerDiarioGuardado(await leerJson(CLAVE_DIARIO_COMIDAS));
}

export async function guardarDiarioComidas(registros: readonly RegistroComida[]): Promise<void> {
  await guardarConFechas(CLAVE_DIARIO_COMIDAS, registros);
}

// Productos envasados ya usados (para escanearlos o buscarlos sin internet).
export async function leerProductosOff(): Promise<Alimento[]> {
  return leerProductosGuardados(await leerJson(CLAVE_PRODUCTOS_OFF));
}

export async function guardarProductosOff(productos: readonly Alimento[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_PRODUCTOS_OFF, JSON.stringify(productos));
}

// Alimentos creados por el usuario.
export async function leerAlimentosPropios(): Promise<Alimento[]> {
  return leerPropiosGuardados(await leerJson(CLAVE_ALIMENTOS_PROPIOS));
}

export async function guardarAlimentosPropios(propios: readonly Alimento[]): Promise<void> {
  await guardarConFechas(CLAVE_ALIMENTOS_PROPIOS, propios);
}

// Alimentos marcados con la estrella, el último marcado primero.
export async function leerAlimentosFavoritos(): Promise<Alimento[]> {
  return leerFavoritosGuardados(await leerJson(CLAVE_FAVORITOS));
}

export async function guardarAlimentosFavoritos(favoritos: readonly Alimento[]): Promise<void> {
  await guardarConFechas(CLAVE_FAVORITOS, favoritos);
}

// ID de dispositivo para la API (X-Dispositivo): se crea la primera vez y queda guardado.
// Se recuerda la promesa para que dos pedidos a la vez no creen dos IDs distintos.
let idDispositivo: Promise<string> | null = null;

export function leerIdDispositivo(): Promise<string> {
  idDispositivo ??= (async () => {
    const guardado = await leerJson(CLAVE_DISPOSITIVO);
    if (esIdDispositivo(guardado)) return guardado;
    const nuevo = nuevoIdDispositivo();
    await AsyncStorage.setItem(CLAVE_DISPOSITIVO, JSON.stringify(nuevo));
    return nuevo;
  })().catch((e) => {
    idDispositivo = null; // que el próximo pedido lo vuelva a intentar
    throw e;
  });
  return idDispositivo;
}

// Los pesos anotados (uno por día).
export async function leerPesos(): Promise<RegistroPeso[]> {
  return leerPesosGuardados(await leerJson(CLAVE_PESOS));
}

export async function guardarPesos(pesos: readonly RegistroPeso[]): Promise<void> {
  await guardarConFechas(CLAVE_PESOS, pesos);
}

// Los ids en Apple Salud de los pesos importados que se borraron o reemplazaron en la app (no se vuelven a traer).
export async function leerPesosSaludDescartados(): Promise<string[]> {
  return leerDescartados(await leerJson(CLAVE_PESOS_SALUD_DESCARTADOS));
}

export async function guardarPesosSaludDescartados(descartados: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_PESOS_SALUD_DESCARTADOS, JSON.stringify(descartados));
}

// Las mediciones con cinta (cuello, cintura, cadera) y la grasa corporal estimada.
export async function leerMediciones(): Promise<MedicionCuerpo[]> {
  return leerMedicionesGuardadas(await leerJson(CLAVE_MEDICIONES));
}

export async function guardarMediciones(mediciones: readonly MedicionCuerpo[]): Promise<void> {
  await guardarConFechas(CLAVE_MEDICIONES, mediciones);
}

// Las estimaciones de grasa con foto: el rango y la fecha. No avisa a la copia: no entran en ella.
export async function leerGrasaFoto(): Promise<EstimacionFoto[]> {
  return leerEstimacionesFoto(await leerJson(CLAVE_GRASA_FOTO));
}

export async function guardarGrasaFoto(estimaciones: readonly EstimacionFoto[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_GRASA_FOTO, JSON.stringify(estimaciones));
}

// El agua del día, toma por toma.
export async function leerAgua(): Promise<TomaAgua[]> {
  return leerAguaGuardada(await leerJson(CLAVE_AGUA));
}

export async function guardarAgua(tomas: readonly TomaAgua[]): Promise<void> {
  await guardarConFechas(CLAVE_AGUA, tomas);
}

// "Borrar mis datos": todo lo que la app guardó en el celu, incluido el ID de dispositivo
// (la próxima vez que se use la API se crea uno nuevo).
export async function borrarTodoEnCelu(): Promise<void> {
  await AsyncStorage.clear();
  idDispositivo = null;
}

// La charla con el coach (los últimos 40 mensajes, con el estado de cada acción).
export async function leerChatCoach(): Promise<MensajeGuardado[]> {
  return leerChatGuardado(await leerJson(CLAVE_CHAT_COACH));
}

export async function guardarChatCoach(mensajes: readonly MensajeGuardado[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_CHAT_COACH, JSON.stringify(mensajes));
}

// Solo en desarrollo: el coach desbloqueado sin premium para probarlo en Expo Go (ver coachHabilitado).
export async function leerDesbloqueoDev(): Promise<boolean> {
  return (await leerJson(CLAVE_DESBLOQUEO_DEV)) === true;
}

export async function guardarDesbloqueoDev(desbloqueado: boolean): Promise<void> {
  await AsyncStorage.setItem(CLAVE_DESBLOQUEO_DEV, JSON.stringify(desbloqueado));
}

// Los últimos consejos del día que dio la IA (el de hoy incluido), con su fecha.
export async function leerConsejosCoach(): Promise<ConsejoGuardado[]> {
  return leerConsejosGuardados(await leerJson(CLAVE_CONSEJOS_COACH));
}

export async function guardarConsejosCoach(consejos: readonly ConsejoGuardado[]): Promise<void> {
  await AsyncStorage.setItem(CLAVE_CONSEJOS_COACH, JSON.stringify(consejos));
}

// Si ya le pedimos a Health Connect el permiso de pasos (para distinguir "sin preguntar" de "denegado").
export async function leerPermisoSaludPedido(): Promise<boolean> {
  return (await leerJson(CLAVE_PERMISO_SALUD_PEDIDO)) === true;
}

export async function guardarPermisoSaludPedido(): Promise<void> {
  await AsyncStorage.setItem(CLAVE_PERMISO_SALUD_PEDIDO, JSON.stringify(true));
}

// Solo en desarrollo: los días de pasos inventados por "Cargar datos falsos" (para poder sacarlos).
export async function leerDiasActividadFalsos(): Promise<string[]> {
  const datos = await leerJson(CLAVE_DIAS_ACTIVIDAD_FALSOS);
  return Array.isArray(datos) ? datos.filter((d): d is string => typeof d === 'string') : [];
}

export async function guardarDiasActividadFalsos(dias: readonly string[]): Promise<void> {
  if (dias.length === 0) await AsyncStorage.removeItem(CLAVE_DIAS_ACTIVIDAD_FALSOS);
  else await AsyncStorage.setItem(CLAVE_DIAS_ACTIVIDAD_FALSOS, JSON.stringify(dias));
}

// Lo que el celu recuerda de la copia en la nube (lib/copia/estado.ts lo valida contra la cuenta).
export async function leerEstadoCopiaGuardado(): Promise<unknown> {
  return leerJson(CLAVE_COPIA);
}

export async function guardarEstadoCopia(estado: unknown): Promise<void> {
  await AsyncStorage.setItem(CLAVE_COPIA, JSON.stringify(estado));
}
