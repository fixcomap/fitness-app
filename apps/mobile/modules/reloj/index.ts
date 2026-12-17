// Puente con la app del reloj (Wear OS). Solo existe en Android; en iPhone y en Expo Go no hay módulo nativo y
// todo queda en no-op.
import { requireOptionalNativeModule, type NativeModule } from 'expo';

type Eventos = {
  accion(evento: { json: string }): void;
};

declare class RelojNativo extends NativeModule<Eventos> {
  publicar(json: string): Promise<boolean>;
}

const nativo = requireOptionalNativeModule<RelojNativo>('Reloj');

export const hayReloj = nativo !== null;

// Manda el estado al reloj. Nunca falla: sin reloj no pasa nada.
export function publicarEstado(json: string): Promise<boolean> {
  return nativo ? nativo.publicar(json).catch(() => false) : Promise.resolve(false);
}

// Escucha las acciones del reloj (el JSON tal cual llega). Devuelve con qué dejar de escuchar.
export function escucharAcciones(alRecibir: (json: string) => void): () => void {
  if (!nativo) return () => {};
  const suscripcion = nativo.addListener('accion', ({ json }) => alRecibir(json));
  return () => suscripcion.remove();
}
