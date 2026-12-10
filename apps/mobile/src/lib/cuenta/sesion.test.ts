import { CLAVE_INSTALACION, CLAVE_SESION, crearAlmacenSesion, leerSesionGuardada, type Guardado, type Sesion } from './sesion';

const TOKEN = 'a'.repeat(43);
const SESION: Sesion = {
  token: TOKEN,
  vence: '2027-03-07T12:00:00.000Z',
  cuenta: { id: '11111111-1111-4111-8111-111111111111', email: 'ana@mail.com' },
};

// Un guardado en memoria (SecureStore o AsyncStorage de mentira).
function enMemoria(inicial: Record<string, string> = {}): Guardado & { datos: Map<string, string> } {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    leer: async (clave) => datos.get(clave) ?? null,
    guardar: async (clave, valor) => {
      datos.set(clave, valor);
    },
    borrar: async (clave) => {
      datos.delete(clave);
    },
  };
}

describe('leerSesionGuardada', () => {
  test('lee una sesión válida', () => {
    expect(leerSesionGuardada(JSON.stringify(SESION))).toEqual(SESION);
    const sinEmail = { ...SESION, cuenta: { ...SESION.cuenta, email: null } };
    expect(leerSesionGuardada(JSON.stringify(sinEmail))).toEqual(sinEmail);
  });

  test('un dato corrupto es "sin sesión"', () => {
    for (const texto of [
      null,
      '',
      'basura',
      '[]',
      JSON.stringify({ ...SESION, token: 'corto' }),
      JSON.stringify({ ...SESION, vence: 'mañana' }),
      JSON.stringify({ ...SESION, cuenta: { id: 'x', email: null } }),
      JSON.stringify({ ...SESION, cuenta: { ...SESION.cuenta, email: 3 } }),
      JSON.stringify({ token: TOKEN, vence: SESION.vence }),
    ]) {
      expect(leerSesionGuardada(texto)).toBeNull();
    }
  });
});

describe('crearAlmacenSesion', () => {
  test('guarda, lee y borra la sesión en SecureStore, no en AsyncStorage', async () => {
    const seguro = enMemoria();
    const comun = enMemoria({ [CLAVE_INSTALACION]: '1' });
    const almacen = crearAlmacenSesion(seguro, comun);
    expect(await almacen.leer()).toBeNull();
    await almacen.guardar(SESION);
    expect(await almacen.leer()).toEqual(SESION);
    expect(JSON.stringify([...comun.datos])).not.toContain(TOKEN);
    await almacen.borrar();
    expect(await almacen.leer()).toBeNull();
  });

  test('en una instalación nueva borra la sesión que quedó en el Keychain de otra', async () => {
    const seguro = enMemoria({ [CLAVE_SESION]: JSON.stringify(SESION) });
    const comun = enMemoria();
    const almacen = crearAlmacenSesion(seguro, comun);
    expect(await almacen.leer()).toBeNull();
    expect(seguro.datos.has(CLAVE_SESION)).toBe(false);
    expect(comun.datos.get(CLAVE_INSTALACION)).toBe('1');
    // Después de eso, una sesión nueva queda.
    await almacen.guardar(SESION);
    expect(await crearAlmacenSesion(seguro, comun).leer()).toEqual(SESION);
  });

  test('en la misma instalación la sesión sigue al volver a abrir la app', async () => {
    const seguro = enMemoria({ [CLAVE_SESION]: JSON.stringify(SESION) });
    const comun = enMemoria({ [CLAVE_INSTALACION]: '1' });
    expect(await crearAlmacenSesion(seguro, comun).leer()).toEqual(SESION);
  });

  test('si falla al revisar la instalación, lo vuelve a intentar la próxima vez', async () => {
    const seguro = enMemoria({ [CLAVE_SESION]: JSON.stringify(SESION) });
    const comun = enMemoria();
    let falla = true;
    const almacen = crearAlmacenSesion(seguro, {
      ...comun,
      leer: async (c) => {
        if (falla) throw new Error('sin disco');
        return comun.leer(c);
      },
    });
    await expect(almacen.leer()).rejects.toThrow('sin disco');
    falla = false;
    expect(await almacen.leer()).toBeNull();
  });
});
