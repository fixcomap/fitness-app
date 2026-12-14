// ¿Es un build interno? Lo es en desarrollo (__DEV__) o si EAS lo armó con el perfil preview o development
// (app.config.ts guarda el perfil en extra.perfilBuild). Production, un build local de release o uno sin perfil
// no son internos: ahí no cuentan las ayudas de prueba aunque alguien cargue la variable por error.
import Constants from 'expo-constants';

export const PERFILES_INTERNOS = ['development', 'preview'] as const;

export function perfilBuild(extra: Record<string, unknown> | undefined = Constants.expoConfig?.extra): string | null {
  const perfil = extra?.perfilBuild;
  return typeof perfil === 'string' && perfil ? perfil : null;
}

export function esBuildInterno(esDesarrollo: boolean = __DEV__, perfil: string | null = perfilBuild()): boolean {
  return esDesarrollo || (PERFILES_INTERNOS as readonly string[]).includes(perfil ?? '');
}
