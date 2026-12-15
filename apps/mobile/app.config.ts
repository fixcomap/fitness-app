// La config de la app sigue en app.json; acá solo se le suma el perfil de EAS con que se arma el build.
// EAS_BUILD_PROFILE lo define EAS solo en cada build (no es una variable que se cargue a mano), así que
// production no puede hacerse pasar por preview. Fuera de EAS (expo start, un build local) no se agrega.
// Lo usa lib/perfilBuild.ts para que el Premium de prueba solo valga en los builds internos.
import type { ConfigContext, ExpoConfig } from 'expo/config';

export const perfilDelBuild = (env: Record<string, string | undefined> = process.env): string | null =>
  env.EAS_BUILD_PROFILE?.trim() || null;

export default ({ config }: ConfigContext): ExpoConfig => {
  const perfil = perfilDelBuild();
  return {
    ...config,
    extra: { ...config.extra, ...(perfil ? { perfilBuild: perfil } : {}) },
  } as ExpoConfig;
};
