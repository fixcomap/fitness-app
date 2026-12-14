import { perfilDelBuild } from '../../app.config';
import { esBuildInterno, perfilBuild } from './perfilBuild';

describe('perfilBuild', () => {
  test('lee el perfil que app.config.ts guardó en extra', () => {
    expect(perfilBuild({ perfilBuild: 'preview' })).toBe('preview');
  });

  test('sin extra o sin perfil, null', () => {
    expect(perfilBuild(undefined)).toBeNull();
    expect(perfilBuild({})).toBeNull();
    expect(perfilBuild({ perfilBuild: '' })).toBeNull();
    expect(perfilBuild({ perfilBuild: 3 })).toBeNull();
  });
});

describe('esBuildInterno', () => {
  test('en desarrollo siempre', () => {
    expect(esBuildInterno(true, null)).toBe(true);
    expect(esBuildInterno(true, 'production')).toBe(true);
  });

  test('en release, solo con perfil preview o development', () => {
    expect(esBuildInterno(false, 'preview')).toBe(true);
    expect(esBuildInterno(false, 'development')).toBe(true);
  });

  test('production, un perfil desconocido o sin perfil (build local) no son internos', () => {
    expect(esBuildInterno(false, 'production')).toBe(false);
    expect(esBuildInterno(false, 'tienda')).toBe(false);
    expect(esBuildInterno(false, null)).toBe(false);
  });
});

describe('app.config.ts', () => {
  test('toma el perfil de EAS_BUILD_PROFILE', () => {
    expect(perfilDelBuild({ EAS_BUILD_PROFILE: 'production' })).toBe('production');
    expect(perfilDelBuild({ EAS_BUILD_PROFILE: ' preview ' })).toBe('preview');
  });

  test('fuera de EAS, null', () => {
    expect(perfilDelBuild({})).toBeNull();
    expect(perfilDelBuild({ EAS_BUILD_PROFILE: '' })).toBeNull();
  });
});
