// "Borrar mis datos" (Perfil): primero lo que guarda la API de este dispositivo y, solo si eso salió bien,
// todo lo del celu. Si la API falla no se borra nada, así se puede volver a intentar con el mismo ID de
// dispositivo (si se borrara antes lo del celu, el ID se perdería y lo de la API ya no se podría borrar).
import { ErrorApi } from './api';

export interface PasosBorrado {
  borrarEnServidor: () => Promise<void>;
  borrarEnCelu: () => Promise<void>;
}

export async function borrarMisDatos({ borrarEnServidor, borrarEnCelu }: PasosBorrado): Promise<void> {
  await borrarEnServidor();
  await borrarEnCelu();
}

// El mensaje para el usuario si no se pudo borrar.
export function mensajeErrorBorrado(error: unknown): string {
  if (error instanceof ErrorApi && (error.tipo === 'red' || error.tipo === 'tiempo')) {
    return 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo. Todavía no se borró nada.';
  }
  return 'No pudimos borrar tus datos. Probá de nuevo en un rato. Todavía no se borró nada.';
}
