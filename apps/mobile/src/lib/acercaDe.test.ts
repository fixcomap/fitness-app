import { CREDITOS, FUENTES_DATOS } from './acercaDe';

test('las fuentes de datos, con licencia y enlace: USDA y Open Food Facts (ODbL)', () => {
  expect(FUENTES_DATOS.map((f) => f.nombre)).toEqual(['USDA FoodData Central', 'Open Food Facts']);
  for (const f of FUENTES_DATOS) {
    expect(f.url).toMatch(/^https:\/\//);
    expect(f.licencia.trim()).not.toBe('');
    expect(f.usoEnLaApp.trim()).not.toBe('');
  }
  expect(FUENTES_DATOS[1].licencia).toMatch(/ODbL/);
});

test('los créditos incluyen a los colaboradores de Open Food Facts', () => {
  expect(CREDITOS.some((c) => /Open Food Facts/.test(c.quien))).toBe(true);
});
