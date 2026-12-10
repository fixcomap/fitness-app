// Vigila eas.json: el premium de prueba (EXPO_PUBLIC_PREMIUM_PRUEBA) desbloquea el coach sin pagar,
// así que sólo puede estar en los perfiles internos preview y development. Ningún otro perfil
// puede tenerlo, ni escrito ni heredado con "extends" (production incluido).
import eas from './eas.json';

const VARIABLE = 'EXPO_PUBLIC_PREMIUM_PRUEBA';
const PERMITIDOS = ['preview', 'development'];

interface Perfil {
  extends?: string;
  environment?: string;
  env?: Record<string, string>;
}

type Perfiles = Record<string, Perfil>;

// Variables de entorno que termina teniendo un perfil, siguiendo la cadena de "extends"
// (como EAS: el perfil hijo pisa al padre).
function envEfectivo(perfiles: Perfiles, nombre: string, visitados: string[] = []): Record<string, string> {
  if (visitados.includes(nombre)) throw new Error(`"extends" circular: ${[...visitados, nombre].join(' → ')}`);
  const perfil = perfiles[nombre];
  if (!perfil) throw new Error(`El perfil "${nombre}" no existe`);
  const heredado = perfil.extends ? envEfectivo(perfiles, perfil.extends, [...visitados, nombre]) : {};
  return { ...heredado, ...perfil.env };
}

// Perfiles que no son preview ni development y terminan con la variable.
function perfilesConPremiumPrueba(perfiles: Perfiles): string[] {
  return Object.keys(perfiles).filter((nombre) => !PERMITIDOS.includes(nombre) && VARIABLE in envEfectivo(perfiles, nombre));
}

const perfiles: Perfiles = eas.build;

describe('eas.json: premium de prueba', () => {
  test('production existe y no tiene la variable, ni escrita ni heredada', () => {
    expect(perfiles.production).toBeDefined();
    expect(envEfectivo(perfiles, 'production')).not.toHaveProperty(VARIABLE);
  });

  test('sólo preview y development la tienen', () => {
    expect(perfilesConPremiumPrueba(perfiles)).toEqual([]);
  });

  test('preview y development la tienen en "1"', () => {
    for (const nombre of PERMITIDOS) expect(envEfectivo(perfiles, nombre)[VARIABLE]).toBe('1');
  });
});

describe('el control detecta los casos prohibidos', () => {
  const base: Perfiles = {
    development: { env: { [VARIABLE]: '1' } },
    preview: { env: { [VARIABLE]: '1' } },
  };

  test('production con la variable escrita', () => {
    expect(perfilesConPremiumPrueba({ ...base, production: { env: { [VARIABLE]: '1' } } })).toEqual(['production']);
  });

  test('production que extiende de preview', () => {
    expect(perfilesConPremiumPrueba({ ...base, production: { extends: 'preview' } })).toEqual(['production']);
  });

  test('cualquier perfil que herede de preview o development, aunque sea en cadena', () => {
    const encadenados: Perfiles = {
      ...base,
      production: {},
      tienda: { extends: 'intermedio' },
      intermedio: { extends: 'development' },
    };
    expect(perfilesConPremiumPrueba(encadenados).sort()).toEqual(['intermedio', 'tienda']);
  });

  test('pisarla con otro valor tampoco alcanza', () => {
    expect(perfilesConPremiumPrueba({ ...base, production: { extends: 'preview', env: { [VARIABLE]: '0' } } })).toEqual([
      'production',
    ]);
  });

  test('un "extends" circular o a un perfil que no existe hace fallar el test', () => {
    expect(() => perfilesConPremiumPrueba({ ...base, a: { extends: 'b' }, b: { extends: 'a' } })).toThrow('circular');
    expect(() => perfilesConPremiumPrueba({ ...base, a: { extends: 'nada' } })).toThrow('no existe');
  });
});

// Las keys de RevenueCat van en las variables de entorno de EAS (development, preview, production), no en
// eas.json, que está en el repo. Cada perfil usa el environment de su nombre.
describe('eas.json: RevenueCat', () => {
  test('ningún perfil tiene keys de RevenueCat escritas', () => {
    for (const nombre of Object.keys(perfiles)) {
      expect(Object.keys(envEfectivo(perfiles, nombre)).filter((v) => v.includes('REVENUECAT'))).toEqual([]);
    }
  });

  test('cada perfil usa el environment de EAS de su nombre (la key del Test Store solo está en development)', () => {
    expect(perfiles.development.environment).toBe('development');
    expect(perfiles.preview.environment).toBe('preview');
    expect(perfiles.production.environment).toBe('production');
  });
});
