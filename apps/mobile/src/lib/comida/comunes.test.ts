import comunesJson from '../../data/comunesArgentina.json';
import { buscarAlimentos, ALIMENTOS_CASEROS, leerAlimento } from './alimentos';
import { ALIMENTOS_COMUNES, alimentoComun, fuenteComun } from './comunes';
import { armarResultados, BUSQUEDA_VACIA } from './openFoodFacts';
import { cantidadInicial, gramosDe } from './porciones';

const comun = (nombre: string) => ALIMENTOS_COMUNES.find((a) => a.nombre === nombre)!;
const nombres = (lista: readonly { nombre: string }[]) => lista.map((a) => a.nombre);
const locales = (texto: string) => buscarAlimentos(texto, [...ALIMENTOS_CASEROS, ...ALIMENTOS_COMUNES], 40);

describe('los comunes de Argentina como alimentos', () => {
  test('uno por producto de la tabla, como envasados de Open Food Facts (mismo id)', () => {
    expect(ALIMENTOS_COMUNES).toHaveLength(comunesJson.length);
    const coca = comun('Coca-Cola Sabor Original');
    expect(coca).toMatchObject({ id: 'off:7790895000997', origen: 'envasado', marca: 'Coca-Cola', codigo: '7790895000997' });
    expect(coca.fuente).toMatch(/^Etiqueta verificada a mano/);
    expect(comun('Oreo').fuente).toBe('Open Food Facts (licencia ODbL), revisado: producto 7622300864934');
  });

  test('las bebidas son líquidas con densidad 1 (los valores son cada 100 ml) y arrancan en ml', () => {
    const coca = comun('Coca-Cola Sabor Original');
    expect(coca).toMatchObject({ liquido: true, densidad: 1 });
    expect(coca.porciones).toEqual([{ nombre: 'vaso', plural: 'vasos', gramos: 200, estimada: false }]);
    expect(cantidadInicial(coca)).toEqual({ modo: 'ml', ml: 200, litros: false });
    expect(gramosDe(coca, { modo: 'ml', ml: 200, litros: false })).toBe(200); // 60 kcal, como la etiqueta
    for (const a of ALIMENTOS_COMUNES) if (a.liquido) expect([a.nombre, a.densidad]).toEqual([a.nombre, 1]);
  });

  test('se leen como cualquier alimento guardado (sin los sinónimos)', () => {
    for (const a of ALIMENTOS_COMUNES) {
      const { sinonimos: _, ...sinSinonimos } = a;
      expect(leerAlimento(a)).toEqual(sinSinonimos);
    }
  });

  test('fuente: verificada a mano o revisada de Open Food Facts', () => {
    expect(fuenteComun({ codigo: '1', verificado: { fecha: '2026-12-03', etiqueta: '60 kcal por 200 ml' } })).toBe(
      'Etiqueta verificada a mano (60 kcal por 200 ml; 2026-12-03)',
    );
    const sinPorcion = alimentoComun({ ...comunesJson[0], porcion: null, liquido: false });
    expect(sinPorcion.porciones).toEqual([]);
    expect(sinPorcion).not.toHaveProperty('liquido');
  });
});

describe('en el buscador, con las caseras', () => {
  test('"coca": la Coca-Cola argentina arriba; la gaseosa cola de las caseras (promedio de EE. UU.), más abajo', () => {
    const r = nombres(locales('coca'));
    expect(r[0]).toBe('Coca-Cola Sabor Original');
    expect(r.indexOf('Gaseosa cola (promedio)')).toBeGreaterThan(0);
    expect(nombres(locales('coca cola'))[0]).toBe('Coca-Cola Sabor Original');
  });

  test('por sinónimo: "7 up", "pepsi black", "leche serenisima"', () => {
    expect(nombres(locales('7 up'))[0]).toBe('7Up');
    expect(nombres(locales('pepsi black'))[0]).toBe('Pepsi Black');
    expect(nombres(locales('leche serenisima'))[0]).toBe('La Serenísima Leche Entera');
  });

  test('si el mismo producto viene en vivo de Open Food Facts, queda el revisado', () => {
    const coca = comun('Coca-Cola Sabor Original');
    const enVivo = { ...coca, nombre: 'coca cola', kcal: 180, fuente: 'Open Food Facts' };
    const items = armarResultados([coca], { alimentos: [enVivo], sinDatos: [] }, BUSQUEDA_VACIA);
    expect(items).toEqual({ principales: [{ tipo: 'alimento', alimento: coca }], mas: [] });
  });
});
