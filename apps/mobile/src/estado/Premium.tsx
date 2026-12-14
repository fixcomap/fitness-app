// Premium: sale del entitlement "Premium" de RevenueCat (ver lib/compras/compras.ts). Sin key o sin el módulo,
// no hay compras: esPremium queda en false y la app funciona como antes (el Premium de prueba de preview y
// development se suma aparte, en coach/chat.ts). Va dentro de Cuenta: con sesión, la compra se ata a la cuenta.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { avisoSinCompras, crearCompras, keyCompras, moduloCompras, moduloPaywall, ofrecerCuenta, type Compras } from '../lib/compras/compras';
import { useCuenta } from './Cuenta';

export interface PremiumValor {
  esPremium: boolean;
  // Abre el paywall. null si no hay compras en este build (sin key o sin el módulo).
  verPlanes: (() => void) | null;
  restaurar: (() => Promise<'premium' | 'sin-compras' | 'error'>) | null;
  // Después de comprar sin cuenta: la hoja "Creá tu cuenta para no perder tu Premium".
  ofrecerCrearCuenta: boolean;
  cerrarOfrecerCuenta: () => void;
}

const SIN_COMPRAS: PremiumValor = {
  esPremium: false,
  verPlanes: null,
  restaurar: null,
  ofrecerCrearCuenta: false,
  cerrarOfrecerCuenta: () => {},
};

const Contexto = createContext<PremiumValor>(SIN_COMPRAS);

// Una sola vez por proceso: el SDK se configura una vez.
let compras: Compras | null | undefined;
let key: string | null = null;
function obtenerCompras(): Compras | null {
  if (compras !== undefined) return compras;
  key = keyCompras(Platform.OS);
  const aviso = avisoSinCompras(Platform.OS);
  if (aviso) console.warn(aviso);
  const sdk = key ? moduloCompras() : null;
  compras = sdk ? crearCompras(sdk, moduloPaywall()) : null;
  return compras;
}

export function ProveedorPremium({ children }: { children: ReactNode }) {
  const { sesion } = useCuenta();
  const [esPremium, setEsPremium] = useState(false);
  const [ofrecerCrearCuenta, setOfrecerCrearCuenta] = useState(false);
  const c = useMemo(() => obtenerCompras(), []);
  const haySesion = useRef(false);
  useEffect(() => {
    haySesion.current = sesion !== null;
  }, [sesion]);

  useEffect(() => {
    if (!c || !key) return;
    try {
      return c.iniciar(key, setEsPremium);
    } catch {
      // si el SDK no se pudo configurar, sin compras
    }
  }, [c]);

  const cuentaId = sesion?.cuenta.id ?? null;
  useEffect(() => {
    if (!c) return;
    let vigente = true;
    c.conCuenta(cuentaId).then((premium) => {
      if (vigente && premium !== null) setEsPremium(premium);
    });
    return () => {
      vigente = false;
    };
  }, [c, cuentaId]);

  const verPlanes = useCallback(() => {
    if (!c) return;
    c.verPlanes().then((resultado) => {
      if (ofrecerCuenta(resultado, haySesion.current)) setOfrecerCrearCuenta(true);
    });
  }, [c]);

  const restaurar = useCallback(async () => {
    if (!c) return 'error' as const;
    const r = await c.restaurar();
    if (r === 'premium') setEsPremium(true);
    return r;
  }, [c]);

  const cerrarOfrecerCuenta = useCallback(() => setOfrecerCrearCuenta(false), []);

  const valor = useMemo<PremiumValor>(
    () =>
      c
        ? { esPremium, verPlanes, restaurar, ofrecerCrearCuenta, cerrarOfrecerCuenta }
        : { ...SIN_COMPRAS, esPremium },
    [c, esPremium, verPlanes, restaurar, ofrecerCrearCuenta, cerrarOfrecerCuenta],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const usePremium = (): PremiumValor => useContext(Contexto);
