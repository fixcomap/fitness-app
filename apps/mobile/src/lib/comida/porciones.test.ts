import type { Alimento } from './alimentos';
import {
  cambiarCantidad,
  cambiarModo,
  cambiarPorcion,
  cantidadInicial,
  detalleCantidad,
  gramosDe,
  leerCantidad,
  leerGramos,
  nutrientesCantidad,
  nutrientesDe,
  sumarNutrientes,
  textoCantidad,
  type Cantidad,
  anchoGramos,
  gramosEscritos,
  textoGramos,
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
  expect(gramosDe(sinPorciones, una)).toBe(0);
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

  test('sin porciones, se queda en gramos', () => {
    const g: Cantidad = { modo: 'gramos', gramos: 100 };
    expect(cambiarModo(sinPorciones, g, 'unidades')).toBe(g);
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

  test('decimales con coma; tocar el campo y salir sin escribir no cambia 4,6 g por 46 g', () => {
    expect(textoGramos(4.6)).toBe('4,6');
    expect(textoGramos(27.6)).toBe('27,6');
    expect(gramosEscritos('4,6', 4.6)).toBeNull();
    expect(gramosEscritos('30', 30)).toBeNull();
    expect(gramosEscritos('12', 4.6)).toBe(12);
    expect(gramosEscritos('abc', 30)).toBeNull();
  });
});
