import {
  avisoSinCompras,
  crearCompras,
  detalleCandado,
  ENTITLEMENT_PREMIUM,
  keyCompras,
  MENSAJES_RESTAURAR,
  ofrecerCuenta,
  cargarModulo,
  tienePremium,
  type ModuloCompras,
  type ModuloPaywall,
} from './compras';

const conPremium = { entitlements: { active: { [ENTITLEMENT_PREMIUM]: {} }, all: {} } } as never;
const sinPremium = { entitlements: { active: {}, all: {} } } as never;

describe('keyCompras', () => {
  const keys = { test: 'test_abc', android: 'goog_abc', ios: 'appl_abc' };

  test('sin keys no hay compras (y nada se rompe)', () => {
    expect(keyCompras('android', {}, false)).toBeNull();
    expect(keyCompras('ios', {}, true)).toBeNull();
    expect(keyCompras('android', { android: '   ' }, false)).toBeNull();
  });

  test('en desarrollo, la del Test Store si está; si no, la de la plataforma', () => {
    expect(keyCompras('android', keys, true)).toBe('test_abc');
    expect(keyCompras('android', { android: 'goog_abc' }, true)).toBe('goog_abc');
  });

  test('en release, nunca la del Test Store (el SDK se cerraría): la de la plataforma', () => {
    expect(keyCompras('android', keys, false)).toBe('goog_abc');
    expect(keyCompras('ios', keys, false)).toBe('appl_abc');
    expect(keyCompras('android', { test: 'test_abc' }, false)).toBeNull();
    // Una key de prueba puesta por error en la variable de la tienda: sin compras antes que cerrarse.
    expect(keyCompras('android', { android: 'test_abc' }, false)).toBeNull();
  });

  test('en web no hay compras', () => {
    expect(keyCompras('web', keys, false)).toBeNull();
  });
});

describe('avisoSinCompras', () => {
  test('en release sin key: avisa que falta, sin datos sensibles', () => {
    expect(avisoSinCompras('android', {}, false)).toBe('[compras] Premium no disponible: falta la key de RevenueCat (android)');
    expect(avisoSinCompras('ios', { android: 'goog_abc' }, false)).toBe(
      '[compras] Premium no disponible: falta la key de RevenueCat (ios)',
    );
  });

  test('en release con una key del Test Store en la variable de la tienda: avisa sin mostrarla', () => {
    const aviso = avisoSinCompras('android', { android: 'test_abc' }, false);
    expect(aviso).toBe('[compras] Premium no disponible: la key de la tienda es del Test Store (android)');
    expect(aviso).not.toContain('test_abc');
  });

  test('con key, en desarrollo o en web, no avisa', () => {
    expect(avisoSinCompras('android', { android: 'goog_abc' }, false)).toBeNull();
    expect(avisoSinCompras('android', {}, true)).toBeNull();
    expect(avisoSinCompras('web', {}, false)).toBeNull();
  });
});

test('el entitlement se llama "Premium", con mayúscula, como en RevenueCat', () => {
  expect(ENTITLEMENT_PREMIUM).toBe('Premium');
});

test('tienePremium: solo con el entitlement "Premium" activo (distingue mayúsculas)', () => {
  expect(tienePremium(conPremium)).toBe(true);
  expect(tienePremium({ entitlements: { active: { premium: {} }, all: {} } } as never)).toBe(false);
  expect(tienePremium(sinPremium)).toBe(false);
  expect(tienePremium({ entitlements: { active: { otro: {} }, all: {} } } as never)).toBe(false);
  expect(tienePremium(null)).toBe(false);
});

test('cargarModulo: si el build no tiene el módulo, null', () => {
  expect(
    cargarModulo(() => {
      throw new Error('no está');
    }),
  ).toBeNull();
});

function sdkFalso({ anonimo = true, premium = false, falla = false } = {}) {
  const oyentes = new Set<(i: never) => void>();
  const sdk = {
    configure: jest.fn(),
    getCustomerInfo: jest.fn(async () => (premium ? conPremium : sinPremium)),
    addCustomerInfoUpdateListener: jest.fn((o) => void oyentes.add(o)),
    removeCustomerInfoUpdateListener: jest.fn((o) => oyentes.delete(o)),
    logIn: jest.fn(async () => {
      if (falla) throw new Error('red');
      return { customerInfo: conPremium };
    }),
    logOut: jest.fn(async () => sinPremium),
    isAnonymous: jest.fn(async () => anonimo),
    restorePurchases: jest.fn(async () => {
      if (falla) throw new Error('red');
      return premium ? conPremium : sinPremium;
    }),
  };
  const avisar = (info: never) => oyentes.forEach((o) => o(info));
  return { sdk, modulo: sdk as unknown as ModuloCompras, avisar, oyentes };
}

const paywallFalso = (resultado: string | Error): ModuloPaywall => ({
  presentPaywallIfNeeded: jest.fn(async () => {
    if (resultado instanceof Error) throw resultado;
    return resultado;
  }),
});

describe('crearCompras', () => {
  test('iniciar: configura con la key, lee el Premium y escucha los cambios; al terminar deja de escuchar', async () => {
    const { sdk, modulo, avisar, oyentes } = sdkFalso({ premium: true });
    const cambios: boolean[] = [];
    const dejar = crearCompras(modulo, null).iniciar('goog_abc', (p) => cambios.push(p));
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: 'goog_abc' });
    await Promise.resolve();
    await Promise.resolve();
    expect(cambios).toEqual([true]);
    avisar(sinPremium);
    expect(cambios).toEqual([true, false]);
    dejar();
    expect(oyentes.size).toBe(0);
  });

  test('conCuenta: con sesión hace logIn con el id de la cuenta; al salir, logOut solo si no era anónimo', async () => {
    const a = sdkFalso();
    const compras = crearCompras(a.modulo, null);
    expect(await compras.conCuenta('cuenta-1')).toBe(true);
    expect(a.sdk.logIn).toHaveBeenCalledWith('cuenta-1');
    expect(await compras.conCuenta(null)).toBeNull(); // ya anónimo: no llama a logOut
    expect(a.sdk.logOut).not.toHaveBeenCalled();
    const b = sdkFalso({ anonimo: false });
    expect(await crearCompras(b.modulo, null).conCuenta(null)).toBe(false);
    expect(b.sdk.logOut).toHaveBeenCalled();
  });

  test('conCuenta: si falla (sin conexión), null y no rompe', async () => {
    expect(await crearCompras(sdkFalso({ falla: true }).modulo, null).conCuenta('cuenta-1')).toBeNull();
  });

  test('verPlanes: abre el paywall si falta el entitlement "Premium"', async () => {
    const paywall = paywallFalso('PURCHASED');
    expect(await crearCompras(sdkFalso().modulo, paywall).verPlanes()).toBe('PURCHASED');
    expect(paywall.presentPaywallIfNeeded).toHaveBeenCalledWith({ requiredEntitlementIdentifier: 'Premium' });
    expect(await crearCompras(sdkFalso().modulo, null).verPlanes()).toBe('sin-paywall');
    expect(await crearCompras(sdkFalso().modulo, paywallFalso(new Error('x'))).verPlanes()).toBe('ERROR');
    expect(await crearCompras(sdkFalso().modulo, paywallFalso('RARO')).verPlanes()).toBe('ERROR');
  });

  test('restaurar: premium, sin compras o error', async () => {
    expect(await crearCompras(sdkFalso({ premium: true }).modulo, null).restaurar()).toBe('premium');
    expect(await crearCompras(sdkFalso().modulo, null).restaurar()).toBe('sin-compras');
    expect(await crearCompras(sdkFalso({ falla: true }).modulo, null).restaurar()).toBe('error');
    expect(MENSAJES_RESTAURAR['sin-compras']).toMatch(/No encontramos compras/);
  });
});

test('ofrecerCuenta: solo después de comprar y sin sesión', () => {
  expect(ofrecerCuenta('PURCHASED', false)).toBe(true);
  expect(ofrecerCuenta('PURCHASED', true)).toBe(false);
  expect(ofrecerCuenta('RESTORED', false)).toBe(false);
  expect(ofrecerCuenta('CANCELLED', false)).toBe(false);
});

test('detalleCandado: con compras, ver los planes; si no, el desbloqueo de desarrollo o solo "Con Premium"', () => {
  expect(detalleCandado(true, true)).toBe('Con Premium · tocá para ver los planes');
  expect(detalleCandado(false, true)).toMatch(/solo desarrollo/);
  expect(detalleCandado(false, false)).toBe('Con Premium');
});
