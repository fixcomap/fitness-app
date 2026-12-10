// Qué se muestra en el detalle de un ejercicio: un video de YouTube o, si no
// tiene, dos imágenes locales que se alternan. Para sumar otro tipo se agrega una
// variante acá y su vista en MediaEjercicio.tsx, sin tocar las pantallas.
import { IMAGENES_EJERCICIOS, type ParImagenes } from '../../data/imagenesEjercicios';
import type { Ejercicio, FormatoVideo } from '../../data/tipos';

export type Medio =
  | { tipo: 'youtube'; videoId: string; formato: FormatoVideo }
  | { tipo: 'imagenes'; imagenes: ParImagenes }
  | { tipo: 'ninguno' };

// El video tiene prioridad; las imágenes son para los ejercicios sin video.
export function medioDeEjercicio(
  ejercicio: Pick<Ejercicio, 'id' | 'youtubeId' | 'videoFormato'>,
  imagenes: Readonly<Record<string, ParImagenes>> = IMAGENES_EJERCICIOS,
): Medio {
  const videoId = ejercicio.youtubeId.trim();
  if (!videoId) {
    const par = imagenes[ejercicio.id];
    return par ? { tipo: 'imagenes', imagenes: par } : { tipo: 'ninguno' };
  }
  // Sin formato guardado se asume horizontal (16:9), como los videos comunes.
  return { tipo: 'youtube', videoId, formato: ejercicio.videoFormato === 'vertical' ? 'vertical' : 'horizontal' };
}

// Cada cuánto se cambia de imagen en un medio de tipo 'imagenes'.
export const INTERVALO_IMAGENES_MS = 1000;

// Índice de la imagen que sigue a `actual` (0 → 1 → 0 …).
export function siguienteImagen(actual: 0 | 1): 0 | 1 {
  return actual === 0 ? 1 : 0;
}

// Proporción ancho / alto de cada formato.
export const PROPORCION: Record<FormatoVideo, number> = { horizontal: 16 / 9, vertical: 9 / 16 };

// Fracción del alto de la pantalla que puede ocupar un video vertical.
export const FRACCION_ALTO_MAXIMO = 0.55;

export interface Dimensiones {
  ancho: number;
  alto: number;
}

// Tamaño del recuadro del video. Los horizontales ocupan todo el ancho en 16:9.
// Los verticales van en 9:16 sin pasar de `altoMaximo`; si no entran, se achican
// manteniendo la proporción (y quedan centrados).
export function dimensionesVideo(anchoDisponible: number, formato: FormatoVideo, altoMaximo: number): Dimensiones {
  if (!(anchoDisponible > 0)) return { ancho: 0, alto: 0 };
  const proporcion = PROPORCION[formato];
  if (formato === 'horizontal') return { ancho: anchoDisponible, alto: Math.round(anchoDisponible / proporcion) };
  const alto = Math.min(anchoDisponible / proporcion, altoMaximo > 0 ? altoMaximo : Infinity);
  return { ancho: Math.round(alto * proporcion), alto: Math.round(alto) };
}

// Miniatura que muestra YouTube para el video. hqdefault existe siempre; en los
// Shorts trae el cuadro vertical centrado, que con "cover" llena el recuadro 9:16.
export function miniaturaVideo(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

// ── Reproductor ──
// El video se ve en un WebView con el iframe de youtube-nocookie.com (el modo de privacidad mejorada de
// YouTube), con HTML armado acá: no depende de páginas de terceros para cargar el reproductor.

export const URL_EMBED = 'https://www.youtube-nocookie.com/embed/';
// El origen del HTML del WebView. YouTube rechaza los embeds sin Referer (error 153): con esto lo tienen.
export const ORIGEN_REPRODUCTOR = 'https://fixcomap.com/';

const ID_VIDEO = /^[A-Za-z0-9_-]{1,64}$/;

// El iframe de YouTube para el video, o null si el id no tiene el formato de YouTube.
export function urlEmbed(videoId: string): string | null {
  const id = videoId.trim();
  if (!ID_VIDEO.test(id)) return null;
  return `${URL_EMBED}${id}?autoplay=1&playsinline=1&rel=0`;
}

// La página del WebView: solo el iframe, ocupando todo el recuadro.
export function htmlReproductor(videoId: string): string | null {
  const url = urlEmbed(videoId);
  if (!url) return null;
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{height:100%;margin:0;background:#000;overflow:hidden}iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}</style>
</head>
<body>
<iframe src="${url}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
</body>
</html>`;
}

// Si el WebView puede cargar esta dirección. La página propia y lo que pasa dentro del iframe, sí.
// Un link que saca la página principal a otro lado (por ejemplo "Ver en YouTube"), no: se abre afuera.
export function quedaEnElReproductor(url: string, esMarcoPrincipal: boolean): boolean {
  if (!esMarcoPrincipal) return true;
  return url === 'about:blank' || url.startsWith(ORIGEN_REPRODUCTOR);
}
