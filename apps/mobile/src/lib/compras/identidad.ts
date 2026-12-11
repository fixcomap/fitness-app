// Con quién verifica la API el Premium en las rutas de IA (X-Compras-Id): el app_user_id de RevenueCat. Sin cuenta
// es el anónimo que genera RevenueCat; con sesión es el id de la cuenta (logIn, ver compras.ts), y la API lo acepta
// solo con el token de esa sesión, así que va junto. Sin compras en este build (o el SDK sin configurar): null, y la
// API responde 403 si exige Premium.
import type { IdentidadCompras } from '../api';
import { leerToken } from '../cuenta/almacenSesion';
import { moduloCompras, type ModuloCompras } from './compras';

const ID_CUENTA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function idCompras(sdk: Pick<ModuloCompras, 'isConfigured' | 'getAppUserID'> | null): Promise<string | null> {
  if (!sdk) return null;
  try {
    if (!(await sdk.isConfigured())) return null;
    return (await sdk.getAppUserID()) || null;
  } catch {
    return null;
  }
}

export async function armarIdentidad(id: string | null, token: () => Promise<string | null>): Promise<IdentidadCompras | null> {
  if (!id) return null;
  return { id, token: ID_CUENTA.test(id) ? await token().catch(() => null) : null };
}

export const identidadCompras = async (): Promise<IdentidadCompras | null> =>
  armarIdentidad(await idCompras(moduloCompras()), leerToken);
