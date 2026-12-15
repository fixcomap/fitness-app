// Premium con RevenueCat (react-native-purchases y su paywall, react-native-purchases-ui).
//
// - Se compra sin cuenta: RevenueCat usa su propio id anónimo (no le mandamos el id de dispositivo ni el email).
//   Con sesión, logIn(cuenta.id) ata la compra a la cuenta, así vale en otro celu; al salir, logOut().
// - esPremium sale del entitlement "Premium" activo (así, con mayúscula, como está en RevenueCat). EXPO_PUBLIC_PREMIUM_PRUEBA (preview y development) sigue
//   sumando Premium aparte (ver coach/chat.ts).
// - Keys públicas en variables de entorno de EAS, no en el repo. La del Test Store solo se usa en un build de
//   desarrollo (__DEV__): en un build de release el SDK se cierra a propósito si la encuentra.
// - Sin key o sin el módulo nativo, no hay compras y la app funciona como antes: nada se rompe.
//
// Las funciones reciben el módulo para poder probarlas con uno falso; el estado está en estado/Premium.tsx.
import type { CustomerInfo } from 'react-native-purchases';

// El identificador del entitlement en RevenueCat. Distingue mayúsculas: tiene que ser igual al del panel.
export const ENTITLEMENT_PREMIUM = 'Premium';

export interface KeysCompras {
  test?: string;
  android?: string;
  ios?: string;
}

// Expo pone el valor al armar el bundle: se leen así, literales. La del Test Store, solo en desarrollo: en un
// build de release __DEV__ es false, el minificador saca la rama y la key no queda en el bundle aunque alguien
// la cargue por error en las variables de production.
export const KEYS: KeysCompras = {
  test: __DEV__ ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY : undefined,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
};

// Las keys del Test Store empiezan así. En un build de release no se usan nunca (el SDK se cerraría).
const PREFIJO_TEST = 'test_';

// La key para configurar el SDK, o null (sin compras). En desarrollo, la del Test Store si está.
export function keyCompras(plataforma: string, keys: KeysCompras = KEYS, esDesarrollo: boolean = __DEV__): string | null {
  const limpia = (k?: string) => k?.trim() || null;
  const test = limpia(keys.test);
  if (esDesarrollo && test) return test;
  const key = plataforma === 'android' ? limpia(keys.android) : plataforma === 'ios' ? limpia(keys.ios) : null;
  if (!key) return null;
  // Por si una key de prueba terminó en la variable de la tienda: en release, mejor sin compras que cerrarse.
  if (!esDesarrollo && key.startsWith(PREFIJO_TEST)) return null;
  return key;
}

// El aviso para el log cuando un build de release (Android o iOS) se queda sin compras, o null si no hace falta.
// Sin la key ni datos del usuario: solo la plataforma y el motivo.
export function avisoSinCompras(plataforma: string, keys: KeysCompras = KEYS, esDesarrollo: boolean = __DEV__): string | null {
  if (esDesarrollo || (plataforma !== 'android' && plataforma !== 'ios')) return null;
  if (keyCompras(plataforma, keys, esDesarrollo)) return null;
  const deLaTienda = (plataforma === 'android' ? keys.android : keys.ios)?.trim();
  const motivo = deLaTienda ? 'la key de la tienda es del Test Store' : 'falta la key de RevenueCat';
  return `[compras] Premium no disponible: ${motivo} (${plataforma})`;
}

export const tienePremium =(info: Pick<CustomerInfo, 'entitlements'> | null | undefined): boolean =>
  info?.entitlements?.active?.[ENTITLEMENT_PREMIUM] !== undefined;

// Lo mínimo del SDK que se usa (así los tests pasan uno falso).
export interface ModuloCompras {
  configure: (opciones: { apiKey: string }) => void;
  getCustomerInfo: () => Promise<Pick<CustomerInfo, 'entitlements'>>;
  addCustomerInfoUpdateListener: (oyente: (info: Pick<CustomerInfo, 'entitlements'>) => void) => void;
  removeCustomerInfoUpdateListener: (oyente: (info: Pick<CustomerInfo, 'entitlements'>) => void) => boolean;
  logIn: (id: string) => Promise<{ customerInfo: Pick<CustomerInfo, 'entitlements'> }>;
  logOut: () => Promise<Pick<CustomerInfo, 'entitlements'>>;
  isAnonymous: () => Promise<boolean>;
  restorePurchases: () => Promise<Pick<CustomerInfo, 'entitlements'>>;
  isConfigured: () => Promise<boolean>;
  getAppUserID: () => Promise<string>;
}

export type ResultadoPaywall = 'NOT_PRESENTED' | 'ERROR' | 'CANCELLED' | 'PURCHASED' | 'RESTORED';

export interface ModuloPaywall {
  presentPaywallIfNeeded: (opciones: { requiredEntitlementIdentifier: string }) => Promise<ResultadoPaywall | string>;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports -- se cargan recién al usarlos: el build puede no tenerlos
const cargarCompras = (): ModuloCompras => require('react-native-purchases').default;
// eslint-disable-next-line @typescript-eslint/no-require-imports -- ídem
const cargarPaywall = (): ModuloPaywall => require('react-native-purchases-ui').default;

// El módulo, o null si este build no lo tiene.
export function cargarModulo<T>(cargar: () => T): T | null {
  try {
    return cargar() ?? null;
  } catch {
    return null;
  }
}
export const moduloCompras = () => cargarModulo(cargarCompras);
export const moduloPaywall = () => cargarModulo(cargarPaywall);

export interface Compras {
  // Configura el SDK y avisa cada vez que cambia el Premium. Devuelve con qué dejar de escuchar.
  iniciar: (key: string, alCambiar: (premium: boolean) => void) => () => void;
  // Con la cuenta de la sesión (o null al salir): logIn / logOut. Devuelve el Premium después del cambio.
  conCuenta: (cuentaId: string | null) => Promise<boolean | null>;
  verPlanes: () => Promise<ResultadoPaywall | 'sin-paywall'>;
  restaurar: () => Promise<'premium' | 'sin-compras' | 'error'>;
}

export function crearCompras(sdk: ModuloCompras, paywall: ModuloPaywall | null): Compras {
  return {
    iniciar(key, alCambiar) {
      sdk.configure({ apiKey: key });
      const oyente = (info: Pick<CustomerInfo, 'entitlements'>) => alCambiar(tienePremium(info));
      sdk.addCustomerInfoUpdateListener(oyente);
      sdk
        .getCustomerInfo()
        .then(oyente)
        .catch(() => {}); // sin conexión y sin nada guardado: queda como estaba
      return () => {
        sdk.removeCustomerInfoUpdateListener(oyente);
      };
    },
    async conCuenta(cuentaId) {
      try {
        if (cuentaId) return tienePremium((await sdk.logIn(cuentaId)).customerInfo);
        if (await sdk.isAnonymous()) return null; // ya estaba sin cuenta: logOut fallaría
        return tienePremium(await sdk.logOut());
      } catch {
        return null;
      }
    },
    async verPlanes() {
      if (!paywall) return 'sin-paywall';
      try {
        const r = await paywall.presentPaywallIfNeeded({ requiredEntitlementIdentifier: ENTITLEMENT_PREMIUM });
        return (['NOT_PRESENTED', 'CANCELLED', 'PURCHASED', 'RESTORED'] as const).find((x) => x === r) ?? 'ERROR';
      } catch {
        return 'ERROR';
      }
    },
    async restaurar() {
      try {
        return tienePremium(await sdk.restorePurchases()) ? 'premium' : 'sin-compras';
      } catch {
        return 'error';
      }
    },
  };
}

// Después de comprar sin cuenta, se ofrece crear una para no perder el Premium.
export const ofrecerCuenta = (resultado: ResultadoPaywall | 'sin-paywall', haySesion: boolean) =>
  resultado === 'PURCHASED' && !haySesion;

export const MENSAJES_RESTAURAR = {
  premium: 'Listo: tu Premium está activo.',
  'sin-compras': 'No encontramos compras de Premium con la cuenta de la tienda de este celu.',
  error: 'No pudimos restaurar las compras. Revisá tu conexión y probá de nuevo.',
} as const;

// El texto de una opción con candado Premium.
export function detalleCandado(hayPlanes: boolean, hayDesbloqueoDev: boolean): string {
  if (hayPlanes) return 'Con Premium · tocá para ver los planes';
  if (hayDesbloqueoDev) return 'Con Premium · tocá para desbloquear (solo desarrollo)';
  return 'Con Premium';
}
