// La sesión de la cuenta (login opcional), guardada en SecureStore: Keychain en iPhone y Keystore en Android, no
// AsyncStorage. Solo en este celu (AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY): no pasa a otro celu con un backup, ahí
// hay que volver a entrar. Sin sesión la app funciona como siempre.
//
// El Keychain de iPhone sobrevive a desinstalar la app. Por eso, la primera vez que arranca una instalación (no
// está la marca en AsyncStorage) se borra cualquier sesión que haya quedado de una instalación anterior.
// "Borrar mis datos" borra la marca con todo lo demás: la sesión se borra antes, en el mismo flujo.

export interface CuentaSesion {
  id: string;
  email: string | null;
}

export interface Sesion {
  token: string;
  vence: string; // ISO; la API la estira con el uso, así que es solo orientativa
  cuenta: CuentaSesion;
}

// Lo mínimo de SecureStore y AsyncStorage que se usa (así los tests pasan unos de mentira).
export interface Guardado {
  leer: (clave: string) => Promise<string | null>;
  guardar: (clave: string, valor: string) => Promise<void>;
  borrar: (clave: string) => Promise<void>;
}

export const CLAVE_SESION = 'sesion';
export const CLAVE_INSTALACION = 'instalacion:v1';

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// La sesión guardada si es válida, o null (un dato corrupto se trata como "sin sesión").
export function leerSesionGuardada(texto: string | null): Sesion | null {
  if (!texto) return null;
  let x: unknown;
  try {
    x = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof x !== 'object' || x === null) return null;
  const { token, vence, cuenta } = x as Record<string, unknown>;
  if (typeof token !== 'string' || !FORMATO_TOKEN.test(token)) return null;
  if (typeof vence !== 'string' || Number.isNaN(Date.parse(vence))) return null;
  if (typeof cuenta !== 'object' || cuenta === null) return null;
  const { id, email } = cuenta as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  if (email !== null && typeof email !== 'string') return null;
  return { token, vence, cuenta: { id, email } };
}

// seguro: SecureStore. comun: AsyncStorage (solo para la marca de instalación).
export function crearAlmacenSesion(seguro: Guardado, comun: Guardado) {
  let primeraVez: Promise<void> | null = null;

  // Una vez por arranque: si esta instalación es nueva, borra la sesión que pudo quedar de otra.
  const revisarInstalacion = () =>
    (primeraVez ??= (async () => {
      if (await comun.leer(CLAVE_INSTALACION)) return;
      await seguro.borrar(CLAVE_SESION);
      await comun.guardar(CLAVE_INSTALACION, '1');
    })().catch((e) => {
      primeraVez = null;
      throw e;
    }));

  return {
    async leer(): Promise<Sesion | null> {
      await revisarInstalacion();
      return leerSesionGuardada(await seguro.leer(CLAVE_SESION));
    },
    async guardar(sesion: Sesion): Promise<void> {
      await revisarInstalacion();
      await seguro.guardar(CLAVE_SESION, JSON.stringify(sesion));
    },
    async borrar(): Promise<void> {
      await seguro.borrar(CLAVE_SESION);
    },
  };
}

export type AlmacenSesion = ReturnType<typeof crearAlmacenSesion>;
