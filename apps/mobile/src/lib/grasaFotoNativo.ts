// Lo nativo de la grasa con foto: achicar cada foto en el celu, pasarla a base64 para mandarla y borrar los
// archivos que quedaron en la caché (la foto de la cámara y la achicada). Las fotos no se guardan en ningún lado.
// Las cuentas del tamaño están en comida/fotoIa.ts (redimension), con tests.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { CALIDAD_JPEG, redimension } from './comida/fotoIa';

// Borra un archivo de la caché si existe. Nunca falla: es limpieza.
export function borrarArchivo(uri: string): void {
  try {
    const archivo = new File(uri);
    if (archivo.exists) archivo.delete();
  } catch {
    // ya no estaba o no se pudo: no hay nada más que hacer
  }
}

// La foto de la cámara, achicada (JPEG, lado mayor 1600 px) y en base64. Borra la original y la achicada.
export async function fotoParaGrasa(uri: string, ancho: number, alto: number): Promise<string> {
  try {
    const contexto = ImageManipulator.manipulate(uri);
    const tamano = redimension(ancho, alto);
    if (tamano) contexto.resize(tamano);
    const imagen = await contexto.renderAsync();
    const guardada = await imagen.saveAsync({ format: SaveFormat.JPEG, compress: CALIDAD_JPEG, base64: true });
    borrarArchivo(guardada.uri);
    imagen.release();
    if (!guardada.base64) throw new Error('La foto no se pudo preparar');
    return guardada.base64;
  } finally {
    borrarArchivo(uri);
  }
}
