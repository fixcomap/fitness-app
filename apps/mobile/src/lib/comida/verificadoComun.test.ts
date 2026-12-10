import { aplicarVerificado, entraEnLaTabla, NOMBRE_SIN_FICHA, type Elegido } from './verificadoComun';

type Ficha = { code?: string; product_name?: string };
const ficha = (code: string): Elegido<Ficha, { kcal: number }> => ({
  f: { code, product_name: 'De Open Food Facts' },
  v: { kcal: 100 },
  revision: { ok: true },
  nombre: 'Nombre en Open Food Facts',
});
const verificado = (codigo?: string) => ({ producto: 'Yogur', kcal: 73, ...(codigo ? { codigo } : {}) });

describe('un producto verificado a mano en los comunes', () => {
  test('sin verificado queda lo que eligió Open Food Facts (o nada)', () => {
    const mejor = ficha('7790000000001');
    expect(aplicarVerificado(mejor, undefined)).toBe(mejor);
    expect(aplicarVerificado(null, undefined)).toBeNull();
    expect(entraEnLaTabla(null)).toBe(false);
  });

  test('gana sobre la ficha: sus valores, y de la ficha sólo el nombre si es el mismo código', () => {
    const r = aplicarVerificado(ficha('7790000000001'), verificado('7790000000001'))!;
    expect(r).toMatchObject({ v: { kcal: 73 }, nombre: 'Nombre en Open Food Facts', f: { code: '7790000000001' } });
    expect(entraEnLaTabla(r)).toBe(true);
  });

  test('con otro código que la ficha: no se mezcla con ella', () => {
    const r = aplicarVerificado(ficha('7790000000001'), verificado('7790000000002'))!;
    expect(r.f).toEqual({ code: '7790000000002' });
    expect(r.nombre).toBe(NOMBRE_SIN_FICHA);
  });

  test('sin código propio toma el de la ficha que encontró Open Food Facts', () => {
    const r = aplicarVerificado(ficha('7790000000001'), verificado())!;
    expect(r.f.code).toBe('7790000000001');
    expect(r.v).toMatchObject({ kcal: 73 });
  });

  test('sin ficha y sin código de barras entra igual: sus datos alcanzan', () => {
    const r = aplicarVerificado<Ficha, { kcal: number }>(null, verificado())!;
    expect(r).toMatchObject({ v: { kcal: 73 }, nombre: NOMBRE_SIN_FICHA, verificado: { producto: 'Yogur' } });
    expect(r.f.code).toBeUndefined();
    expect(entraEnLaTabla(r)).toBe(true);
  });

  test('una ficha sin código y sin verificado no entra', () => {
    expect(entraEnLaTabla({ f: {} })).toBe(false);
  });
});
