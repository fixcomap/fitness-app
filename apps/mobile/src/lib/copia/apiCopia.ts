// Las rutas de la copia en la API propia (apps/api/src/rutasCopia.js), siempre con la sesión.
import { crearEnvio, ErrorApi, type OpcionesCliente } from '../api';

export interface SeccionRemota {
  seccion: string;
  version: number;
}

// subir: ok con la versión nueva, o conflicto si otro celu subió antes (hay que bajarla y juntarla).
export type Subida = { ok: true; version: number } | { ok: false };

export interface ClienteCopia {
  listar: (senal?: AbortSignal) => Promise<SeccionRemota[]>;
  // null si la sección no está en la nube.
  leer: (seccion: string, senal?: AbortSignal) => Promise<{ version: number; datos: unknown } | null>;
  subir: (seccion: string, version: number, datos: unknown, senal?: AbortSignal) => Promise<Subida>;
  // Borra una sección (los meses que el celu ya descartó por viejos). Si no estaba, también anda.
  borrar: (seccion: string, senal?: AbortSignal) => Promise<void>;
}

const MAL_RESPONDIDO = 'No entendimos la respuesta del servidor. Probá de nuevo.';
const malRespondido = () => new ErrorApi('respuesta', MAL_RESPONDIDO, 200);
const objeto = (x: unknown): Record<string, unknown> | null =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
const esVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

// GET /copia → { secciones: [{ seccion, version, bytes, actualizada }], ... }
export function leerListaCopia(x: unknown): SeccionRemota[] | null {
  const secciones = objeto(x)?.secciones;
  if (!Array.isArray(secciones)) return null;
  const lista: SeccionRemota[] = [];
  for (const s of secciones) {
    const r = objeto(s);
    if (!r || typeof r.seccion !== 'string' || !esVersion(r.version)) return null;
    lista.push({ seccion: r.seccion, version: r.version });
  }
  return lista;
}

const ruta = (seccion: string) => `/copia/${encodeURIComponent(seccion)}`;

export function crearClienteCopia(opciones: OpcionesCliente): ClienteCopia {
  const enviar = crearEnvio(opciones);
  const conSesion = { conSesion: true };
  return {
    async listar(senal) {
      const lista = leerListaCopia(await enviar('GET', '/copia', null, senal, conSesion));
      if (!lista) throw malRespondido();
      return lista;
    },
    async leer(seccion, senal) {
      try {
        const r = objeto(await enviar('GET', ruta(seccion), null, senal, conSesion));
        if (!r || !esVersion(r.version) || !('datos' in r)) throw malRespondido();
        return { version: r.version, datos: r.datos };
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 404) return null;
        throw e;
      }
    },
    async subir(seccion, version, datos, senal) {
      try {
        const r = objeto(await enviar('PUT', ruta(seccion), { json: { version, datos } }, senal, conSesion));
        if (!r || !esVersion(r.version)) throw malRespondido();
        return { ok: true, version: r.version };
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 409) return { ok: false };
        throw e;
      }
    },
    async borrar(seccion, senal) {
      await enviar('DELETE', ruta(seccion), null, senal, conSesion);
    },
  };
}
