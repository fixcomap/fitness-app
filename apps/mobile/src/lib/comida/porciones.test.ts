import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import {
  cambiarCantidad,
  cambiarMedida,
  cambiarModo,
  cambiarPorcion,
  cantidadInicial,
  detalleCantidad,
  gramosDe,
  leerCantidad,
  leerGramos,
  leerLitros,
  leerMl,
  medidaDe,
  medidasDe,
  mlEscritos,
  nutrientesCantidad,
  nutrientesDe,
  sumarNutrientes,
  textoCantidad,
  type Cantidad,
  anchoGramos,
  ANCHO_DIGITO,
  gramosEscritos,
  textoGramos,
  textoLitros,
} from './porciones';

// Los valores del diseño (milanesa de carne al horno, 245 kcal cada 100 g).
const milanesa: Alimento = {
  id: 'casera:prueba',
  nombre: 'Milanesa de carne al horno',
  origen: 'casera',
  marca: null,
  codigo: null,
  imagen: null,
  kcal: 245,
  proteinas: 22,
  carbos: 14,
  grasas: 11.3,
  porciones: [{ nombre: 'milanesa', plural: 'milanesas', gramos: 150, estimada: true }],
  fuente: 'prueba',
};
const sinPorciones: Alimento = { ...milanesa, porciones: [] };
const una: Cantidad = { modo: 'unidades', unidades: 1, porcion: 0 };

test('cantidad inicial: 1 unidad, o 100 g si no hay porciones', () => {
  expect(cantidadInicial(milanesa)).toEqual(una);
  expect(cantidadInicial(sinPorciones)).toEqual({ modo: 'gramos', gramos: 100 });
});

test('gramos de unidades y de gramos', () => {
  expect(gramosDe(milanesa, { ...una, unidades: 1.5 })).toBe(225);
  expect(gramosDe(milanesa, { modo: 'gramos', gramos: 80 })).toBe(80);
  expect(gramosDe(sinPorciones, { ...una, porcion: 9 })).toBe(0); // una porción que no tiene
});

test('kcal y macros de la porción (1 milanesa = 368 kcal, como en el diseño)', () => {
  expect(nutrientesCantidad(milanesa, una)).toEqual({ kcal: 368, proteinas: 33, carbos: 21, grasas: 17 });
  expect(nutrientesDe(milanesa, 0)).toEqual({ kcal: 0, proteinas: 0, carbos: 0, grasas: 0 });
  expect(nutrientesDe(milanesa, 33).proteinas).toBe(7.3);
});

test('sumar nutrientes', () => {
  expect(
    sumarNutrientes([
      { kcal: 90, proteinas: 4.1, carbos: 10, grasas: 3.2 },
      { kcal: 220, proteinas: 3.2, carbos: 24.1, grasas: 12 },
    ]),
  ).toEqual({ kcal: 310, proteinas: 7.3, carbos: 34.1, grasas: 15.2 });
  expect(sumarNutrientes([])).toEqual({ kcal: 0, proteinas: 0, carbos: 0, grasas: 0 });
});

describe('cambiarCantidad', () => {
  test('unidades de a media, entre 0,5 y 20', () => {
    expect(cambiarCantidad(una, 1)).toEqual({ ...una, unidades: 1.5 });
    expect(cambiarCantidad({ ...una, unidades: 0.5 }, -1)).toEqual({ ...una, unidades: 0.5 });
    expect(cambiarCantidad({ ...una, unidades: 20 }, 1)).toEqual({ ...una, unidades: 20 });
  });

  const gramos = (g: number, sentido: 1 | -1) =>
    (cambiarCantidad({ modo: 'gramos', gramos: g }, sentido) as { gramos: number }).gramos;

  test('gramos de a 10 desde 100 g, al múltiplo siguiente o anterior', () => {
    expect(gramos(100, 1)).toBe(110);
    expect(gramos(110, -1)).toBe(100);
    expect(gramos(103, 1)).toBe(110);
    expect(gramos(155, 1)).toBe(160);
    expect(gramos(155, -1)).toBe(150);
    expect(gramos(200, 1)).toBe(210);
    expect(gramos(1995, 1)).toBe(2000);
    expect(gramos(2000, 1)).toBe(2000);
  });

  test('gramos de a 5 hasta 100 g; fuera de múltiplo, al siguiente o anterior de 5', () => {
    expect(gramos(23, 1)).toBe(25);
    expect(gramos(23, -1)).toBe(20);
    expect(gramos(50, 1)).toBe(55);
    expect(gramos(60, -1)).toBe(55);
    expect(gramos(95, 1)).toBe(100);
    expect(gramos(97, 1)).toBe(100);
    expect(gramos(100, -1)).toBe(95);
    expect(gramos(103, -1)).toBe(100);
  });

  test('debajo de 5 g: el + va a 5 y el − al mínimo (1 g)', () => {
    expect(gramos(1, 1)).toBe(5);
    expect(gramos(4.6, 1)).toBe(5);
    expect(gramos(4.6, -1)).toBe(1);
    expect(gramos(5, -1)).toBe(1);
    expect(gramos(1, -1)).toBe(1);
  });
});

describe('cambiarModo', () => {
  test('de unidades a gramos y vuelta', () => {
    expect(cambiarModo(milanesa, { ...una, unidades: 1.5 }, 'gramos')).toEqual({ modo: 'gramos', gramos: 225 });
    expect(cambiarModo(milanesa, { modo: 'gramos', gramos: 230 }, 'unidades')).toEqual({ ...una, unidades: 1.5 });
    expect(cambiarModo(milanesa, { modo: 'gramos', gramos: 20 }, 'unidades')).toEqual({ ...una, unidades: 0.5 });
  });

  test('sin porción propia, a la genérica que más se acerca (100 g → ½ vaso, no 20 cucharaditas)', () => {
    const g: Cantidad = { modo: 'gramos', gramos: 100 };
    expect(cambiarModo(sinPorciones, g, 'unidades')).toEqual({ modo: 'unidades', unidades: 0.5, porcion: 3 });
    expect(cambiarModo(sinPorciones, { modo: 'gramos', gramos: 15 }, 'unidades')).toEqual({ ...una, porcion: 1 });
  });

  test('un plato no tiene porciones: se queda en gramos', () => {
    const plato = { ...sinPorciones, origen: 'plato' as const };
    const g: Cantidad = { modo: 'gramos', gramos: 100 };
    expect(cambiarModo(plato, g, 'unidades')).toBe(g);
  });
});

describe('elegir la porción', () => {
  // Manteca: cucharadita de 5 g y cucharada de 14 g.
  const manteca: Alimento = {
    ...milanesa,
    porciones: [
      { nombre: 'cucharadita', plural: 'cucharaditas', gramos: 5, estimada: true },
      { nombre: 'cucharada', plural: 'cucharadas', gramos: 14, estimada: true },
    ],
  };
  const cucharaditas = (unidades: number): Cantidad => ({ modo: 'unidades', unidades, porcion: 0 });

  test('cambiar de porción mantiene cuántas (2 cucharaditas → 2 cucharadas), con los gramos de la nueva', () => {
    const dos = cambiarPorcion(manteca, cucharaditas(2), 1);
    expect(dos).toEqual({ modo: 'unidades', unidades: 2, porcion: 1 });
    expect(gramosDe(manteca, dos)).toBe(28);
    expect(textoCantidad(manteca, dos)).toBe('2 cucharadas');
    expect(detalleCantidad(manteca, cambiarPorcion(manteca, cucharaditas(0.5), 1))).toBe('0,5 cucharadas · 7 g');
  });

  test('no siempre la primera: el − y + y el paso a gramos usan la porción elegida', () => {
    const una = cambiarPorcion(manteca, cucharaditas(1), 1);
    expect(cambiarCantidad(una, 1)).toEqual({ modo: 'unidades', unidades: 1.5, porcion: 1 });
    expect(cambiarModo(manteca, una, 'gramos')).toEqual({ modo: 'gramos', gramos: 15 }); // 14 g, al múltiplo de 5
  });

  test('desde gramos, 1 de esa porción; una porción que no existe no cambia nada', () => {
    expect(cambiarPorcion(manteca, { modo: 'gramos', gramos: 30 }, 1)).toEqual({ modo: 'unidades', unidades: 1, porcion: 1 });
    expect(cambiarPorcion(manteca, cucharaditas(2), 5)).toEqual(cucharaditas(2));
    expect(cambiarPorcion(sinPorciones, cucharaditas(2), 0)).toEqual(cucharaditas(2));
  });

  test('lo guardado con otra porción se lee bien', () => {
    expect(leerCantidad({ modo: 'unidades', unidades: 3, porcion: 1 }, manteca)).toEqual({ modo: 'unidades', unidades: 3, porcion: 1 });
    expect(leerCantidad({ modo: 'unidades', unidades: 3, porcion: 2 }, manteca)).toBeNull();
  });
});

test('leer gramos escritos a mano', () => {
  expect(leerGramos('150')).toBe(150);
  expect(leerGramos('1.200')).toBe(1200);
  expect(leerGramos('4')).toBe(4);
  expect(leerGramos('0')).toBeNull();
  expect(leerGramos('2001')).toBeNull();
  expect(leerGramos('12,5')).toBeNull();
});

test('textos de la cantidad', () => {
  expect(textoCantidad(milanesa, una)).toBe('1 milanesa');
  expect(textoCantidad(milanesa, { ...una, unidades: 1.5 })).toBe('1,5 milanesas');
  expect(textoCantidad(milanesa, { modo: 'gramos', gramos: 1200 })).toBe('1.200 g');
  expect(detalleCantidad(milanesa, una)).toBe('1 milanesa · 150 g');
  expect(detalleCantidad(milanesa, { modo: 'gramos', gramos: 200 })).toBe('200 g');
});

test('leer la cantidad guardada', () => {
  expect(leerCantidad(una, milanesa)).toEqual(una);
  expect(leerCantidad({ modo: 'gramos', gramos: 200 }, milanesa)).toEqual({ modo: 'gramos', gramos: 200 });
  expect(leerCantidad({ ...una, porcion: 3 }, milanesa)).toBeNull();
  expect(leerCantidad({ ...una, unidades: 0 }, milanesa)).toBeNull();
  expect(leerCantidad({ modo: 'gramos', gramos: 9000 }, milanesa)).toBeNull();
  expect(leerCantidad('x', milanesa)).toBeNull();
});

describe('campo de gramos desde 1 g (bug en iPhone: se veía 1, 10, 20, 3, 4, 50, 6, 70, 8)', () => {
  const recorrer = (desde: number, sentido: 1 | -1, veces: number) => {
    let c: Cantidad = { modo: 'gramos', gramos: desde };
    const textos: string[] = [];
    for (let i = 0; i < veces; i++) {
      c = cambiarCantidad(c, sentido);
      textos.push(textoGramos((c as { gramos: number }).gramos));
    }
    return textos;
  };

  test('con + desde 1 g: de a 5 hasta 100 y de a 10 después, siempre con todos los dígitos', () => {
    expect(['1', ...recorrer(1, 1, 23)]).toEqual([
      '1', '5', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60', '65', '70', '75', '80', '85',
      '90', '95', '100', '110', '120', '130',
    ]);
  });

  test('con − desde 130 g: de a 10 hasta 100, de a 5 hasta 5, después 1 y se queda ahí', () => {
    expect(recorrer(130, -1, 26)).toEqual([
      '120', '110', '100', '95', '90', '85', '80', '75', '70', '65', '60', '55', '50', '45', '40', '35', '30',
      '25', '20', '15', '10', '5', '1', '1', '1', '1',
    ]);
    // 5 ml de aceite: + va a 5 y − al mínimo
    expect(recorrer(4.6, 1, 1)).toEqual(['5']);
    expect(recorrer(4.6, -1, 1)).toEqual(['1']);
  });

  test('el campo tiene ancho para todos sus dígitos (no depende de que iOS lo re-mida)', () => {
    for (const texto of ['1', '10', '20', '30', '40', '50', '60', '70', '80', '4,6', '27,6', '2000']) {
      const digitos = texto.replace(/\D/g, '').length;
      expect(anchoGramos(texto)).toBeGreaterThanOrEqual(digitos * 0.65);
    }
    expect(anchoGramos('30')).toBe(anchoGramos('10')); // mismos dígitos, mismo ancho (tabulares)
    expect(anchoGramos('100')).toBeGreaterThan(anchoGramos('30'));
  });

  test('de 999 a 1000 (g y ml) no se corta el último dígito: cada dígito entra, con margen', () => {
    const conMargen = (texto: string) => {
      const digitos = texto.replace(/\D/g, '').length;
      expect(anchoGramos(texto)).toBeGreaterThanOrEqual(digitos * ANCHO_DIGITO + 0.25);
    };
    for (const valor of [999, 1000, 1500, 2000, 3000]) {
      conMargen(textoGramos(valor)); // el campo de gramos y el de ml muestran lo mismo
      // al tocar + o − en g y en ml se llega a esos valores con todos sus dígitos
      expect(textoGramos(valor)).toBe(String(valor));
    }
    expect(textoCantidad(milanesa, { modo: 'gramos', gramos: 1000 })).toBe('1.000 g'); // el punto, sólo en el texto
    expect(cambiarCantidad({ modo: 'gramos', gramos: 999 }, 1)).toEqual({ modo: 'gramos', gramos: 1000 });
    expect(cambiarCantidad({ modo: 'ml', ml: 995, litros: false }, 1)).toEqual({ modo: 'ml', ml: 1000, litros: false });
    // 1000 es más ancho que 999, y 4 dígitos ocupan lo mismo sean cuales sean
    expect(anchoGramos('1000')).toBeGreaterThan(anchoGramos('999'));
    expect(anchoGramos('3000')).toBe(anchoGramos('1500'));
    // los litros, con coma: "2,75"
    conMargen(textoLitros(2750));
  });

  test('decimales con coma; tocar el campo y salir sin escribir no cambia 4,6 g por 46 g', () => {
    expect(textoGramos(4.6)).toBe('4,6');
    expect(textoGramos(27.6)).toBe('27,6');
    expect(gramosEscritos('4,6', 4.6)).toBeNull();
    expect(gramosEscritos('30', 30)).toBeNull();
    expect(gramosEscritos('12', 4.6)).toBe(12);
    expect(gramosEscritos('abc', 30)).toBeNull();
  });
});

describe('líquidos en ml y L', () => {
  const casera = (id: string) => ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!;
  const leche = casera('leche-entera'); // 1,03 g/ml, taza de 250 g
  const aceite = casera('aceite'); // 0,92 g/ml, cucharada de 13,5 g
  const ml = (n: number, litros = false): Cantidad => ({ modo: 'ml', ml: n, litros });

  test('se proponen en ml: lo de su primera porción (redondeado al paso), o un vaso sin porción', () => {
    expect(cantidadInicial(leche)).toEqual(ml(240)); // 250 g / 1,03 = 242,7 ml
    expect(cantidadInicial(aceite)).toEqual(ml(15)); // 13,5 g / 0,92 = 14,7 ml
    expect(cantidadInicial(casera('gaseosa-cola'))).toEqual(ml(250));
    expect(cantidadInicial({ ...leche, porciones: [] })).toEqual(ml(200));
    // lo que no es líquido, como siempre
    expect(cantidadInicial(casera('miel'))).toEqual({ modo: 'unidades', unidades: 1, porcion: 0 });
  });

  test('los gramos salen de la densidad, y de ahí las kcal', () => {
    expect(gramosDe(leche, ml(240))).toBe(247.2);
    expect(gramosDe(aceite, ml(15))).toBe(13.8);
    expect(gramosDe(leche, ml(1500, true))).toBe(1545);
    expect(nutrientesCantidad(leche, ml(240))).toEqual(nutrientesDe(leche, 247.2));
  });

  test('el texto: en ml o en L, y en el diario con los gramos', () => {
    expect(textoCantidad(leche, ml(240))).toBe('240 ml');
    expect(textoCantidad(leche, ml(1500, true))).toBe('1,5 L');
    expect(textoCantidad(leche, ml(250, true))).toBe('0,25 L');
    expect(detalleCantidad(leche, ml(240))).toBe('240 ml · 247 g');
    expect(detalleCantidad(leche, ml(2000))).toBe('2.000 ml · 2.060 g');
  });

  test('el − y + en ml: de a 5 hasta 100 y de a 10 arriba, de 1 a 3.000 ml', () => {
    const paso = (n: number, sentido: 1 | -1) => (cambiarCantidad(ml(n), sentido) as { ml: number }).ml;
    expect([paso(95, 1), paso(100, 1), paso(110, -1), paso(100, -1), paso(243, 1), paso(243, -1)]).toEqual([
      100, 110, 100, 95, 250, 240,
    ]);
    expect([paso(5, -1), paso(1, -1), paso(1, 1), paso(3000, 1)]).toEqual([1, 1, 5, 3000]);
  });

  test('el − y + en L: de a 0,25 L, sin bajar de 0,25 L ni pasar de 3 L; el − nunca sube', () => {
    const paso = (n: number, sentido: 1 | -1) => (cambiarCantidad(ml(n, true), sentido) as { ml: number }).ml;
    expect([paso(1000, 1), paso(1000, -1), paso(1100, 1), paso(1100, -1)]).toEqual([1250, 750, 1250, 1000]);
    expect([paso(250, -1), paso(300, -1), paso(2900, 1), paso(3000, 1)]).toEqual([250, 250, 3000, 3000]);
    // 0,24 L (240 ml pasados a L): el − se queda, el + va a 0,25 L
    expect([paso(240, -1), paso(240, 1)]).toEqual([240, 250]);
    expect(cambiarCantidad(ml(1000, true), 1)).toEqual(ml(1250, true)); // sigue en L
  });

  test('las medidas: unidades si tiene porciones, gramos siempre, ml y L sólo los líquidos', () => {
    expect(medidasDe(leche)).toEqual(['unidades', 'gramos', 'ml', 'L']);
    expect(medidasDe({ ...leche, porciones: [] })).toEqual(['unidades', 'gramos', 'ml', 'L']); // las genéricas
    expect(medidasDe(casera('miel'))).toEqual(['unidades', 'gramos']);
    expect(medidaDe(ml(240))).toBe('ml');
    expect(medidaDe(ml(240, true))).toBe('L');
    expect(medidaDe(una)).toBe('unidades');
  });

  test('cambiar de medida mantiene más o menos lo mismo; de ml a L es lo mismo, visto distinto', () => {
    const taza: Cantidad = { modo: 'unidades', unidades: 1, porcion: 0 };
    expect(cambiarMedida(leche, taza, 'ml')).toEqual(ml(240));
    expect(cambiarMedida(leche, ml(240), 'L')).toEqual(ml(240, true));
    expect(cambiarMedida(leche, ml(1500, true), 'ml')).toEqual(ml(1500));
    expect(cambiarMedida(leche, ml(240), 'gramos')).toEqual({ modo: 'gramos', gramos: 245 }); // 247,2 g, a 5
    expect(cambiarMedida(leche, ml(500), 'unidades')).toEqual({ ...taza, unidades: 2 }); // 515 g / 250 g
    expect(cambiarMedida(leche, { modo: 'gramos', gramos: 515 }, 'L')).toEqual(ml(500, true));
    // lo que no es líquido no pasa a ml
    const miel: Cantidad = { modo: 'gramos', gramos: 20 };
    expect(cambiarMedida(casera('miel'), miel, 'ml')).toBe(miel);
  });

  test('escribir ml y L', () => {
    expect([leerMl('250'), leerMl('1.500'), leerMl('0'), leerMl('3001'), leerMl('1,5')]).toEqual([250, 1500, null, null, null]);
    expect([leerLitros('1,5'), leerLitros('0.75'), leerLitros('2'), leerLitros('3,5'), leerLitros('a')]).toEqual([
      1500, 750, 2000, null, null,
    ]);
    expect(textoLitros(1500)).toBe('1,5');
    expect(textoLitros(240)).toBe('0,24');
    // sin cambios: null; en L se escribe en L
    expect(mlEscritos('240', 240, false)).toBeNull();
    expect(mlEscritos('1,5', 1500, true)).toBeNull();
    expect(mlEscritos('2', 1500, true)).toBe(2000);
    expect(mlEscritos('300', 240, false)).toBe(300);
  });

  test('lo guardado en ml: sólo en líquidos y dentro de los límites', () => {
    expect(leerCantidad({ modo: 'ml', ml: 240, litros: false }, leche)).toEqual(ml(240));
    expect(leerCantidad({ modo: 'ml', ml: 1500, litros: true }, leche)).toEqual(ml(1500, true));
    expect(leerCantidad({ modo: 'ml', ml: 240 }, leche)).toEqual(ml(240)); // sin litros: en ml
    expect(leerCantidad({ modo: 'ml', ml: 0, litros: false }, leche)).toBeNull();
    expect(leerCantidad({ modo: 'ml', ml: 3500, litros: false }, leche)).toBeNull();
    expect(leerCantidad({ modo: 'ml', ml: 240, litros: false }, casera('miel'))).toBeNull();
  });
});
