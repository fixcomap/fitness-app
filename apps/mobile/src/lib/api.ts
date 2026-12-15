// Cliente de la API propia (apps/api). La URL sale de EXPO_PUBLIC_API_URL (apps/mobile/.env, que no va
// al repo; en EXPO_PUBLIC_ solo va la URL, nunca claves: Expo la mete en el código de la app).
// Cada pedido lleva X-Dispositivo: un UUID que genera la app la primera vez y guarda en el celu.
// La lectura de respuestas y errores son funciones puras (con tests); crearClienteApi recibe fetch.
import { randomUUID } from 'expo-crypto';

import { leerRespuestaCoach, type RespuestaCoach } from './coach/acciones';
import { leerRespuestaConsejo, type Consejo, type PedidoConsejo } from './coach/consejo';
import type { PedidoCoach } from './coach/contexto';
import type { Comida } from './comida/diario';
import { leerResultadoFoto, type ItemFoto } from './comida/respuestaFoto';
import { leerRespuestaTabla, type TablaFoto } from './comida/respuestaTabla';
import type { PedidoReporte } from './reporte';
import { leerRespuestaGrasa, type RangoGrasaFoto } from './respuestaGrasa';

export const URL_API = process.env.EXPO_PUBLIC_API_URL ?? '';
// El coach y la foto tardan unos segundos; con mala señal, un poco más.
export const ESPERA_MS = 30_000;

export type TipoErrorApi =
  | 'sin-url' // falta EXPO_PUBLIC_API_URL
  | 'red' // sin conexión o la API no responde
  | 'tiempo' // tardó más de ESPERA_MS
  | 'limite' // 429: límite diario o demasiados pedidos seguidos
  | 'no-disponible' // 503: la IA está apagada
  | 'pedido' // 4xx: lo que mandó la app no es válido
  | 'sesion' // 401: la sesión de la cuenta venció o no es válida
  | 'servidor' // 5xx
  | 'respuesta'; // respondió 200 con algo que no se entiende

// motivo: el que manda la API en algunas respuestas (por ejemplo 'incorrecto' o 'mails' en las de la cuenta).
export class ErrorApi extends Error {
  constructor(
    readonly tipo: TipoErrorApi,
    mensaje: string,
    readonly status: number | null = null,
    readonly motivo: string | null = null,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

const MENSAJES: Record<TipoErrorApi, string> = {
  'sin-url': 'Falta configurar la dirección de la API.',
  red: 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.',
  tiempo: 'El coach tardó demasiado en responder. Probá de nuevo.',
  limite: 'Llegaste al límite por ahora. Probá más tarde.',
  'no-disponible': 'El coach no está disponible en este momento.',
  pedido: 'No pudimos mandar el mensaje.',
  sesion: 'Tu sesión venció. Volvé a entrar.',
  servidor: 'Algo falló del lado del coach. Probá de nuevo.',
  respuesta: 'No entendimos la respuesta del coach. Probá de nuevo.',
};

// "http://192.168.0.10:3000/" + "/coach" → "http://192.168.0.10:3000/coach". null si la base no es http(s).
export function urlDe(base: string, ruta: string): string | null {
  const limpia = base.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/.test(limpia)) return null;
  return `${limpia}/${ruta.replace(/^\/+/, '')}`;
}

// El error para un status que no es 2xx. Usa el mensaje de la API si lo trae (por ejemplo el del límite
// diario: "Llegaste al límite de 30 mensajes por hoy…") en los casos en que está escrito para el usuario:
// también los 4xx que traen un motivo (los de la cuenta: "El código no es correcto. Te quedan 4 intentos.").
export function errorDeRespuesta(status: number, cuerpo: unknown): ErrorApi {
  const tipo: TipoErrorApi =
    status === 429
      ? 'limite'
      : status === 503
        ? 'no-disponible'
        : status === 401
          ? 'sesion'
          : status >= 500
            ? 'servidor'
            : 'pedido';
  const campo = (nombre: string) => {
    const valor = typeof cuerpo === 'object' && cuerpo !== null ? (cuerpo as Record<string, unknown>)[nombre] : null;
    return typeof valor === 'string' ? valor.trim() : '';
  };
  const deLaApi = campo('error');
  const motivo = campo('motivo') || null;
  const paraElUsuario = tipo === 'limite' || tipo === 'no-disponible' || status === 422 || (status < 500 && motivo !== null);
  return new ErrorApi(tipo, paraElUsuario && deLaApi ? deLaApi : MENSAJES[tipo], status, motivo);
}

// ── ID de dispositivo ──

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function esIdDispositivo(x: unknown): x is string {
  return typeof x === 'string' && UUID.test(x);
}

// UUID v4 con el generador criptográfico del sistema (expo-crypto).
export function nuevoIdDispositivo(): string {
  return randomUUID();
}

// ── Cliente ──

export interface OpcionesCliente {
  url?: string; // por defecto URL_API
  fetch?: typeof fetch;
  dispositivo: () => Promise<string>; // leerIdDispositivo de almacenamiento.ts
  esperaMs?: number;
  // El token de la sesión de la cuenta (lib/cuenta), o null sin sesión. Solo lo llevan las rutas de la cuenta.
  sesion?: () => Promise<string | null>;
  // Con quién verifica la API el Premium (identidadCompras, de compras/identidad.ts): el app_user_id de RevenueCat
  // y, si es el id de la cuenta, el token de su sesión. Solo lo llevan las rutas de IA (todas Premium).
  compras?: () => Promise<IdentidadCompras | null>;
}

export interface IdentidadCompras {
  id: string;
  token: string | null;
}

export interface ClienteApi {
  coach: (pedido: PedidoCoach, senal?: AbortSignal) => Promise<RespuestaCoach>;
  // La foto ya en JPEG. comida: una pista para la IA (de qué comida del día es). Una lista vacía es que
  // no encontró comida en la foto.
  fotoComida: (foto: Blob, comida: Comida | null, senal?: AbortSignal) => Promise<ItemFoto[]>;
  // Comida por voz: lo dictado o escrito. Misma respuesta que la foto.
  comidaDicha: (texto: string, comida: Comida | null, senal?: AbortSignal) => Promise<ItemFoto[]>;
  // La foto de la tabla nutricional, ya en JPEG: los valores cada 100 g o 100 ml. null si no se pudo leer.
  tablaNutricional: (foto: Blob, senal?: AbortSignal) => Promise<TablaFoto | null>;
  // La grasa corporal con dos fotos (JPEG en base64): el rango estimado. Las fotos no se guardan.
  grasaFoto: (fotos: { frente: string; costado: string }, senal?: AbortSignal) => Promise<RangoGrasaFoto>;
  consejo: (pedido: PedidoConsejo, senal?: AbortSignal) => Promise<Consejo>;
  // "Borrar mis datos": borra lo que la API guarda de este dispositivo (DELETE /usuario).
  borrarUsuario: (senal?: AbortSignal) => Promise<void>;
  // "Reportar respuesta": nos llega por mail (POST /reportes). Sin fotos.
  reportar: (reporte: PedidoReporte, senal?: AbortSignal) => Promise<void>;
}

// Lo que se manda: JSON (el coach), la foto tal cual (image/jpeg) o nada (GET y DELETE).
export type Cuerpo = { json: unknown } | { jpeg: Blob } | null;
export type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';
// conSesion: el pedido lleva "Authorization: Bearer <token>"; sin sesión no se manda (error 'sesion').
// conCompras: lleva X-Compras-Id (y la sesión, si el id es el de la cuenta) para que la API verifique el Premium.
export type Enviar = (
  metodo: Metodo,
  ruta: string,
  cuerpo: Cuerpo,
  senal?: AbortSignal,
  opciones?: { conSesion?: boolean; conCompras?: boolean },
) => Promise<unknown>;

// El pedido a la API, con el ID de dispositivo, el tiempo máximo y los errores ya convertidos a ErrorApi.
export function crearEnvio({
  url = URL_API,
  fetch: pedir = fetch,
  dispositivo,
  esperaMs = ESPERA_MS,
  sesion = async () => null,
  compras = async () => null,
}: OpcionesCliente): Enviar {
  return async function enviar(metodo, ruta, cuerpo, senal, { conSesion = false, conCompras = false } = {}) {
    const destino = urlDe(url, ruta);
    if (!destino) throw new ErrorApi('sin-url', MENSAJES['sin-url']);
    const token = conSesion ? await sesion() : null;
    if (conSesion && !token) throw new ErrorApi('sesion', MENSAJES.sesion);
    const deCompras = conCompras ? await compras().catch(() => null) : null;
    const control = new AbortController();
    let porTiempo = false;
    const corte = setTimeout(() => {
      porTiempo = true;
      control.abort();
    }, esperaMs);
    const cancelar = () => control.abort();
    if (senal?.aborted) control.abort();
    senal?.addEventListener('abort', cancelar);
    try {
      let respuesta: Response;
      try {
        const headers: Record<string, string> = { 'X-Dispositivo': await dispositivo() };
        if (deCompras) headers['X-Compras-Id'] = deCompras.id;
        const autorizacion = token ?? deCompras?.token;
        if (autorizacion) headers.Authorization = `Bearer ${autorizacion}`;
        if (cuerpo) headers['Content-Type'] = 'jpeg' in cuerpo ? 'image/jpeg' : 'application/json';
        respuesta = await pedir(destino, {
          method: metodo,
          headers,
          ...(cuerpo ? { body: 'jpeg' in cuerpo ? cuerpo.jpeg : JSON.stringify(cuerpo.json) } : {}),
          signal: control.signal,
        });
      } catch (e) {
        if (senal?.aborted) throw e; // lo canceló quien pidió: no es un error para mostrar
        throw new ErrorApi(porTiempo ? 'tiempo' : 'red', MENSAJES[porTiempo ? 'tiempo' : 'red']);
      }
      // 204 (DELETE) no trae cuerpo.
      const datos: unknown = respuesta.status === 204 ? null : await respuesta.json().catch(() => null);
      if (!respuesta.ok) throw errorDeRespuesta(respuesta.status, datos);
      return datos;
    } finally {
      clearTimeout(corte);
      senal?.removeEventListener('abort', cancelar);
    }
  };
}

export function crearClienteApi(opciones: OpcionesCliente): ClienteApi {
  const enviarTodo = crearEnvio(opciones);
  // Las rutas de IA son Premium: llevan la identidad de compras.
  const enviar: Enviar = (metodo, ruta, cuerpo, senal) => enviarTodo(metodo, ruta, cuerpo, senal, { conCompras: true });
  return {
    async coach(pedido, senal) {
      const respuesta = leerRespuestaCoach(await enviar('POST', '/coach', { json: pedido }, senal));
      if (!respuesta) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return respuesta;
    },
    async fotoComida(foto, comida, senal) {
      const ruta = comida ? `/comida/foto?comida=${comida}` : '/comida/foto';
      const items = leerResultadoFoto(await enviar('POST', ruta, { jpeg: foto }, senal));
      if (!items) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return items;
    },
    async comidaDicha(texto, comida, senal) {
      const json = { texto, ...(comida && { comida }) };
      const items = leerResultadoFoto(await enviar('POST', '/comida/texto', { json }, senal));
      if (!items) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return items;
    },
    async tablaNutricional(foto, senal) {
      const tabla = leerRespuestaTabla(await enviar('POST', '/comida/tabla', { jpeg: foto }, senal));
      if (tabla === undefined) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return tabla;
    },
    async grasaFoto(fotos, senal) {
      const rango = leerRespuestaGrasa(await enviar('POST', '/cuerpo/grasa', { json: fotos }, senal));
      if (!rango) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return rango;
    },
    async consejo(pedido, senal) {
      const consejo = leerRespuestaConsejo(await enviar('POST', '/coach/consejo', { json: pedido }, senal));
      if (!consejo) throw new ErrorApi('respuesta', MENSAJES.respuesta, 200);
      return consejo;
    },
    async borrarUsuario(senal) {
      await enviarTodo('DELETE', '/usuario', null, senal);
    },
    async reportar(reporte, senal) {
      await enviarTodo('POST', '/reportes', { json: reporte }, senal);
    },
  };
}
