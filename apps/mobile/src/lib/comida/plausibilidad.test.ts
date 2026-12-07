import lista from '../../../scripts/comunes-argentina.lista.json';
import verificados from '../../../scripts/comunes-argentina.verificados.json';
import comunes from '../../data/comunesArgentina.json';
import {
  cierranLasKcal,
  esCategoriaComun,
  kcalDeMacros,
  MAXIMO_KCAL,
  pareceCargadoPorPorcion,
  RANGOS_KCAL,
  revisarGenerico,
  revisarValores,
} from './plausibilidad';

describe('kcal de los macros', () => {
  test('proteínas y carbos 4, grasas 9', () => {
    expect(kcalDeMacros({ kcal: 0, proteinas: 10, carbos: 20, grasas: 5 })).toBe(165);
  });

  test('alcohol: % vol × 0,789 g × 7 kcal (una cerveza de 4,9 % y 3,6 g de carbos ≈ 41 kcal)', () => {
    expect(kcalDeMacros({ kcal: 0, proteinas: 0.4, carbos: 3.6, grasas: 0, alcohol: 4.9 })).toBeCloseTo(43.1, 1);
  });

  test('polioles y fibra a 2 kcal', () => {
    expect(kcalDeMacros({ kcal: 0, proteinas: 0, carbos: 50, grasas: 0, polioles: 20, fibra: 5 })).toBe(170);
  });
});

describe('cierran las kcal', () => {
  test('±15 %', () => {
    expect(cierranLasKcal({ kcal: 42, proteinas: 0, carbos: 10.6, grasas: 0 })).toBe(true);
    expect(cierranLasKcal({ kcal: 48, proteinas: 0, carbos: 10.6, grasas: 0 })).toBe(true); // +13 %
    expect(cierranLasKcal({ kcal: 180, proteinas: 0, carbos: 10.6, grasas: 0 })).toBe(false); // kJ como kcal
  });

  test('lo que casi no tiene kcal: ±5 kcal', () => {
    expect(cierranLasKcal({ kcal: 1, proteinas: 0, carbos: 0, grasas: 0 })).toBe(true);
    expect(cierranLasKcal({ kcal: 7, proteinas: 0, carbos: 0, grasas: 0 })).toBe(false);
  });
});

describe('revisar valores', () => {
  const coca = { kcal: 42, proteinas: 0, carbos: 10.6, grasas: 0 };

  test('creíbles: cierran y están en el rango de la categoría', () => {
    expect(revisarValores(coca, 'gaseosa')).toEqual({ ok: true });
    expect(revisarValores({ kcal: 0.4, proteinas: 0, carbos: 0.1, grasas: 0 }, 'gaseosa-zero')).toEqual({ ok: true });
  });

  test('gaseosa común: desde 20 kcal (la Coca-Cola Original de Argentina tiene 30/100 ml)', () => {
    expect(revisarValores({ kcal: 30, proteinas: 0, carbos: 7.5, grasas: 0 }, 'gaseosa')).toEqual({ ok: true });
  });

  test('agua saborizada hasta 40 (Levité Pomelo, 36); alfajor desde 350; budín y tostadas, aparte del pan', () => {
    expect(revisarValores({ kcal: 36, proteinas: 0, carbos: 8.5, grasas: 0 }, 'agua-saborizada')).toEqual({ ok: true });
    expect(revisarValores({ kcal: 365, proteinas: 6.5, carbos: 67.5, grasas: 7.8 }, 'alfajor')).toEqual({ ok: true });
    const budin = { kcal: 397, proteinas: 6.3, carbos: 51.7, grasas: 18.3 };
    expect(revisarValores(budin, 'budin-pasteleria')).toEqual({ ok: true });
    expect(revisarValores(budin, 'panificado')).toMatchObject({ ok: false, tipo: 'rango' });
    expect(revisarValores({ kcal: 468, proteinas: 9.6, carbos: 72, grasas: 15.6 }, 'tostadas-crackers')).toEqual({
      ok: true,
    });
  });

  test('cierran pero fuera del rango de su categoría: tipo rango', () => {
    expect(revisarValores({ kcal: 139, proteinas: 0, carbos: 34.8, grasas: 0 }, 'gaseosa')).toEqual({
      ok: false,
      tipo: 'rango',
      motivo: '139 kcal fuera de 20–55 para gaseosa',
    });
  });

  test('si no cierran, es por eso aunque también estén fuera de rango', () => {
    expect(revisarValores({ kcal: 180, proteinas: 0, carbos: 10.6, grasas: 0 }, 'gaseosa')).toMatchObject({
      ok: false,
      tipo: 'cierre',
    });
  });

  test('sin categoría, sólo que cierren', () => {
    expect(revisarValores({ kcal: 139, proteinas: 0, carbos: 34.8, grasas: 0 })).toEqual({ ok: true });
    expect(revisarValores({ ...coca, kcal: 180 })).toEqual({
      ok: false,
      tipo: 'cierre',
      motivo: 'las kcal no cierran: 180 declaradas, 42.4 por los macros',
    });
  });

  test('faltan valores o los macros suman más de 100 g', () => {
    expect(revisarValores({ ...coca, grasas: NaN })).toMatchObject({ ok: false, motivo: 'faltan valores' });
    expect(revisarValores({ kcal: 500, proteinas: 50, carbos: 50, grasas: 10 })).toMatchObject({ ok: false });
  });

  test('una cerveza sin % de alcohol en la ficha: lo que sobra tiene que ser alcohol creíble', () => {
    const quilmes = { kcal: 42, proteinas: 0.4, carbos: 3.6, grasas: 0 };
    expect(revisarValores(quilmes, 'cerveza')).toEqual({ ok: true, alcoholInferido: 4.7 });
    expect(revisarValores({ ...quilmes, alcohol: 4.9 }, 'cerveza')).toEqual({ ok: true });
    // con 14 g de carbos no sobra nada para el alcohol
    expect(revisarValores({ ...quilmes, carbos: 14 }, 'cerveza')).toMatchObject({ ok: false });
    // con otra categoría no se infiere nada
    expect(revisarValores(quilmes, 'jugo')).toMatchObject({ ok: false });
  });
});

describe('la lista del script de los comunes', () => {
  test('categorías conocidas, nombres sin repetir, con lo que hace falta para buscar', () => {
    expect(lista.length).toBeGreaterThanOrEqual(150);
    expect(lista.length).toBeLessThanOrEqual(250);
    expect(new Set(lista.map((p) => p.nombre)).size).toBe(lista.length);
    for (const p of lista) {
      expect(esCategoriaComun(p.categoria)).toBe(true);
      expect(p.buscar.trim()).not.toBe('');
      expect(p.debe.length).toBeGreaterThan(0);
      expect(p.marca.trim()).not.toBe('');
    }
  });

  test('cada categoría con un rango que tiene sentido', () => {
    for (const { min, max } of Object.values(RANGOS_KCAL)) {
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeGreaterThan(min);
      expect(max).toBeLessThanOrEqual(900);
    }
  });
});

describe('los verificados a mano con la etiqueta', () => {
  test('cada uno es de un producto de la lista, sin repetir, con fecha y lo que dice la etiqueta', () => {
    expect(new Set(verificados.map((v) => v.producto)).size).toBe(verificados.length);
    for (const v of verificados) {
      expect(lista.some((p) => p.nombre === v.producto)).toBe(true);
      expect(v.verificado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.etiqueta.trim()).not.toBe('');
      if (v.codigo !== undefined) expect(v.codigo).toMatch(/^\d{8,14}$/);
    }
  });

  test('sus valores pasan la revisión de su categoría (si no, el script avisa pero entran igual)', () => {
    for (const v of verificados) {
      const { categoria } = lista.find((p) => p.nombre === v.producto)!;
      expect([v.producto, revisarValores(v, esCategoriaComun(categoria) ? categoria : undefined)]).toEqual([
        v.producto,
        { ok: true },
      ]);
    }
  });

  test('Coca-Cola Sabor Original: 30 kcal y 7,5 g de carbos cada 100 ml (60 kcal y 15 g por vaso de 200 ml)', () => {
    const coca = verificados.find((v) => v.producto === 'Coca-Cola Original')!;
    expect(coca).toMatchObject({ kcal: 30, proteinas: 0, carbos: 7.5, grasas: 0, codigo: '7790895000997' });
    expect(coca.porcion?.cantidad).toBe(200);
  });
});

describe('la tabla de comunes de Argentina (src/data/comunesArgentina.json)', () => {
  test('sólo productos que pasan la revisión de su categoría, de la lista, con código válido y sin repetir', () => {
    expect(comunes.length).toBeGreaterThan(40);
    const conCodigo = comunes.filter((c) => c.codigo !== null);
    expect(new Set(conCodigo.map((c) => c.codigo)).size).toBe(conCodigo.length);
    expect(new Set(comunes.map((c) => c.nombre)).size).toBe(comunes.length);
    for (const c of comunes) {
      // Sin código sólo un verificado a mano (Open Food Facts no tiene su ficha).
      if (c.codigo === null) expect([c.nombre, 'verificado' in c]).toEqual([c.nombre, true]);
      else expect(c.codigo).toMatch(/^\d{8,14}$/);
      expect(esCategoriaComun(c.categoria)).toBe(true);
      if (!esCategoriaComun(c.categoria)) continue;
      expect([c.nombre, revisarValores(c, c.categoria).ok]).toEqual([c.nombre, true]);
      const deLaLista = lista.some((p) => p.nombre === c.nombre) || verificados.some((v) => v.nombre === c.nombre);
      expect([c.nombre, deLaLista]).toEqual([c.nombre, true]);
    }
  });

  test('los líquidos, con densidad; los verificados a mano, con sus valores', () => {
    for (const c of comunes) if ('liquido' in c && c.liquido) expect(c.densidad).toBeGreaterThan(0);
    const coca = comunes.find((c) => c.codigo === '7790895000997')!;
    expect(coca).toMatchObject({ nombre: 'Coca-Cola Sabor Original', kcal: 30, carbos: 7.5, liquido: true });
  });
});

describe('la revisión sin categoría (la base de Open Food Facts de Argentina)', () => {
  const ok = { ok: true };
  test('pasa lo que cierra 4-4-9 (±15 %) con los cuatro valores', () => {
    expect(revisarGenerico({ kcal: 490, proteinas: 5.5, carbos: 65, grasas: 23 })).toEqual(ok); // Oreo
    expect(revisarGenerico({ kcal: 0, proteinas: 0, carbos: 0, grasas: 0 })).toEqual(ok); // agua, gaseosa zero
    expect(revisarGenerico({ kcal: 884, proteinas: 0, carbos: 0, grasas: 100 })).toEqual(ok); // aceite
    // 4×10 + 4×60 + 9×10 = 370: 15 % arriba (425) todavía cierra; 20 % (444), no.
    expect(revisarGenerico({ kcal: 425, proteinas: 10, carbos: 60, grasas: 10 })).toEqual(ok);
    expect(revisarGenerico({ kcal: 444, proteinas: 10, carbos: 60, grasas: 10 })).toMatchObject({ ok: false, tipo: 'cierre' });
  });

  test('sin algún valor, con macros de más de 100 g o con más de 900 kcal, no pasa', () => {
    expect(revisarGenerico({ kcal: 300, proteinas: NaN, carbos: 60, grasas: 5 })).toMatchObject({ tipo: 'faltan' });
    expect(revisarGenerico({ kcal: 900, proteinas: 50, carbos: 50, grasas: 20 })).toMatchObject({ tipo: 'macros' });
    expect(MAXIMO_KCAL).toBe(900);
    // Algo que cierra y pasa de 900 (grasa pura con alcohol, 955 por los macros): afuera por el rango.
    expect(revisarGenerico({ kcal: 950, proteinas: 0, carbos: 0, grasas: 100, alcohol: 10 })).toMatchObject({
      ok: false,
      tipo: 'rango',
    });
  });

  test('cargado por porción: por porción sin saber cuánto pesa, o los mismos valores cada 100 g y por porción', () => {
    expect(pareceCargadoPorPorcion({ nutrition_data_per: 'serving' })).toBe(true);
    expect(pareceCargadoPorPorcion({ nutrition_data_per: 'serving', serving_quantity: 30 })).toBe(false);
    const copiados = { 'energy-kcal_100g': 119, 'energy-kcal_serving': 119 };
    expect(pareceCargadoPorPorcion({ serving_quantity: 25, nutriments: copiados })).toBe(true);
    expect(pareceCargadoPorPorcion({ serving_quantity: '25', nutriments: copiados })).toBe(true);
    // Con una porción de 100 g es lógico que sean iguales.
    expect(pareceCargadoPorPorcion({ serving_quantity: 100, nutriments: copiados })).toBe(false);
    const bien = { 'energy-kcal_100g': 476, 'energy-kcal_serving': 119 };
    expect(pareceCargadoPorPorcion({ nutrition_data_per: '100g', serving_quantity: 25, nutriments: bien })).toBe(false);
    expect(pareceCargadoPorPorcion({ nutrition_data_per: '100g', nutriments: { 'energy-kcal_100g': 476 } })).toBe(false);
  });
});
