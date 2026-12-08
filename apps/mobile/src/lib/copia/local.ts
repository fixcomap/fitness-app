// Leer y guardar en el celu todo lo que entra en la copia (ver secciones.ts).
// Guardar lo que vino de la nube se hace con la app desmontada (useReiniciarApp): así ningún estado en memoria
// vuelve a guardar encima lo que tenía antes.
import {
  guardarAgua,
  guardarAlimentosFavoritos,
  guardarAlimentosPropios,
  guardarCargas,
  guardarConfiguracion,
  guardarDiarioComidas,
  guardarHistorialEntreno,
  guardarMediciones,
  guardarPerfil,
  guardarPesos,
  guardarRutinas,
  leerAgua,
  leerAlimentosFavoritos,
  leerAlimentosPropios,
  leerCargas,
  leerConfiguracionGuardada,
  leerDiarioComidas,
  leerHistorialEntreno,
  leerMediciones,
  leerPerfil,
  leerPesos,
  leerRutinas,
} from '../almacenamiento';
import type { DatosCopiables } from './secciones';

export async function leerDatosCopiables(): Promise<DatosCopiables> {
  const [perfil, config, rutinas, entrenos, pesos, medidas, agua, pasos, propios, favoritos, comidas] = await Promise.all([
    leerPerfil(),
    leerConfiguracionGuardada(),
    leerRutinas(),
    leerHistorialEntreno(),
    leerPesos(),
    leerMediciones(),
    leerAgua(),
    leerCargas(),
    leerAlimentosPropios(),
    leerAlimentosFavoritos(),
    leerDiarioComidas(),
  ]);
  return { perfil, config, rutinas, entrenos, pesos, medidas, agua, pasos, propios, favoritos, comidas };
}

export async function guardarDatosCopiables(datos: DatosCopiables): Promise<void> {
  await Promise.all([
    datos.perfil ? guardarPerfil(datos.perfil) : Promise.resolve(),
    guardarConfiguracion(datos.config),
    guardarRutinas(datos.rutinas),
    guardarHistorialEntreno(datos.entrenos),
    guardarPesos(datos.pesos),
    guardarMediciones(datos.medidas),
    guardarAgua(datos.agua),
    guardarCargas(datos.pasos),
    guardarAlimentosPropios(datos.propios),
    guardarAlimentosFavoritos(datos.favoritos),
    guardarDiarioComidas(datos.comidas),
  ]);
}
