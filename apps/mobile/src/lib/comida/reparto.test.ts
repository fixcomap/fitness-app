import { comidasQueFaltan, REPARTO, repartirLoQueQueda, textoDiaPasado, textoPorcion } from './reparto';

const secciones = (conAlgo: string[]) =>
  (['desayuno', 'almuerzo', 'merienda', 'cena', 'snacks'] as const).map((comida) => ({
    comida,
    registros: conAlgo.includes(comida) ? [{}] : [],
  }));
const a = (hora: number) => new Date(2026, 11, 4, hora, 30);

test('el reparto es 25/35/15/25 y suma el día entero', () => {
  expect(Object.values(REPARTO).reduce((s, r) => s + r.parte, 0)).toBeCloseTo(1, 10);
  expect(REPARTO.almuerzo).toEqual({ parte: 0.35, hasta: 15 });
});

describe('qué comidas faltan', () => {
  test('a la mañana, todas', () => {
    expect(comidasQueFaltan(secciones([]), a(8))).toEqual(['desayuno', 'almuerzo', 'merienda', 'cena']);
  });

  test('las que ya tienen algo no; los snacks nunca', () => {
    expect(comidasQueFaltan(secciones(['desayuno', 'snacks']), a(9))).toEqual(['almuerzo', 'merienda', 'cena']);
  });

  test('si pasó la hora sin cargar, se supone salteada', () => {
    // 16:30: el desayuno (hasta las 11) se salteó; la merienda (hasta las 19) todavía está a tiempo
    expect(comidasQueFaltan(secciones(['almuerzo']), a(16))).toEqual(['merienda', 'cena']);
    expect(comidasQueFaltan(secciones(['almuerzo']), a(19))).toEqual(['cena']);
  });

  test('a las 23 ya no falta nada', () => {
    expect(comidasQueFaltan(secciones([]), a(23))).toEqual([]);
  });
});

describe('repartir lo que queda', () => {
  test('en proporción a la parte de cada una: almuerzo 35, merienda 15, cena 25 (de 75)', () => {
    const r = repartirLoQueQueda({ kcal: 1500, proteinas: 90 }, ['almuerzo', 'merienda', 'cena']);
    expect(r).toEqual({
      almuerzo: { kcal: 700, proteinas: 42 },
      merienda: { kcal: 300, proteinas: 18 },
      cena: { kcal: 500, proteinas: 30 },
    });
  });

  test('si falta una sola, se lleva todo', () => {
    expect(repartirLoQueQueda({ kcal: 640, proteinas: 35 }, ['cena'])).toEqual({ cena: { kcal: 640, proteinas: 35 } });
  });

  test('sin nada que repartir o sin comidas que falten, vacío', () => {
    expect(repartirLoQueQueda({ kcal: 0, proteinas: 20 }, ['cena'])).toEqual({});
    expect(repartirLoQueQueda({ kcal: 500, proteinas: 20 }, [])).toEqual({});
  });

  test('la proteína ya cubierta no suma (nada de negativos)', () => {
    expect(repartirLoQueQueda({ kcal: 500, proteinas: -10 }, ['cena'])).toEqual({ cena: { kcal: 500, proteinas: 0 } });
  });
});

test('textos, sin retar', () => {
  expect(textoPorcion({ kcal: 1250, proteinas: 40 })).toBe('≈ 1.250 kcal · 40 g prot');
  expect(textoPorcion({ kcal: 300, proteinas: 0 })).toBe('≈ 300 kcal');
  expect(textoDiaPasado(true)).toBe('Hoy fue un día más pesado, mañana se equilibra');
  expect(textoDiaPasado(false)).toBe('Ese día fue más pesado');
  expect(textoDiaPasado(true)).not.toMatch(/pasaste|exceso|cuidado/i);
});
