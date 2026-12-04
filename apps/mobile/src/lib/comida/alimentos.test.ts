import caseras from '../../data/alimentosCaseros.json';
import {
  ALIMENTOS_CASEROS,
  buscarAlimentos,
  buscarCaseras,
  coincidencia,
  esAproximado,
  LIMITES_DENSIDAD,
  leerAlimento,
  normalizar,
  sinSinonimos,
  subtituloAlimento,
  textoBusqueda,
  type Alimento,
} from './alimentos';
import { cantidadInicial } from './porciones';

const nombres = (lista: readonly Alimento[]) => lista.map((a) => a.nombre);

describe('base de comidas caseras', () => {
  test('alrededor de 100 comidas, con ids únicos', () => {
    expect(ALIMENTOS_CASEROS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(ALIMENTOS_CASEROS.map((a) => a.id)).size).toBe(ALIMENTOS_CASEROS.length);
  });

  test('cada una cita su alimento de USDA FoodData Central', () => {
    for (const c of caseras) {
      expect(c.fuente.base).toBe('USDA FoodData Central');
      expect(c.fuente.alimentos.length).toBeGreaterThan(0);
      for (const a of c.fuente.alimentos) {
        expect(Number.isInteger(a.fdcId)).toBe(true);
        expect(a.descripcion).not.toBe('');
      }
    }
  });

  test('las porciones por unidad están marcadas como estimadas', () => {
    for (const a of ALIMENTOS_CASEROS) {
      expect(a.porciones.length).toBeGreaterThan(0);
      for (const p of a.porciones) {
        expect(p.estimada).toBe(true);
        expect(p.gramos).toBeGreaterThan(0);
      }
    }
  });

  test('las kcal cuadran con los macros (4·P + 4·C + 9·G, ±20 %)', () => {
    for (const a of ALIMENTOS_CASEROS.filter((x) => x.kcal >= 50)) {
      const atwater = 4 * a.proteinas + 4 * a.carbos + 9 * a.grasas;
      expect(Math.abs(atwater - a.kcal) / a.kcal).toBeLessThan(0.2);
    }
  });

  test('pasan la validación de lo guardado', () => {
    // los sinónimos no se guardan: son sólo para buscar
    for (const a of ALIMENTOS_CASEROS) expect(leerAlimento(a)).toEqual(sinSinonimos(a));
  });

  test('tiene las comidas pedidas', () => {
    const todos = normalizar(nombres(ALIMENTOS_CASEROS).join(' | '));
    for (const n of [
      'milanesa de carne frita',
      'milanesa de pollo al horno',
      'empanada de humita',
      'fugazzeta',
      'noquis',
      'vacio',
      'morcilla',
      'choripan',
      'pure de papas',
      'medialuna',
      'alfajor',
      'dulce de leche',
      'mate cocido con leche',
      'cafe con leche',
      'aceite de girasol',
      'mayonesa',
      'salsa de tomate',
      'salsa blanca',
      'salsa golf',
    ]) {
      expect(todos).toContain(n);
    }
  });
});

test('pan de hamburguesa: el de USDA, por unidad de 44 g', () => {
  const pan = ALIMENTOS_CASEROS.find((c) => c.id === 'casera:pan-hamburguesa');
  expect(pan).toMatchObject({ nombre: 'Pan de hamburguesa', kcal: 279, proteinas: 9.8, carbos: 50.1, grasas: 3.9 });
  expect(pan?.porciones).toEqual([{ nombre: 'pan', plural: 'panes', gramos: 44, estimada: true }]);
  expect(caseras.find((c) => c.id === 'pan-hamburguesa')?.fuente.alimentos).toEqual([
    { fdcId: 172796, descripcion: 'Rolls, hamburger or hotdog, plain', dataset: 'SR Legacy (2018)' },
  ]);
  expect(nombres(buscarCaseras('pan de hamburguesa'))[0]).toBe('Pan de hamburguesa');
});

describe('densidad y líquidos', () => {
  const casera = (id: string) => ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!;

  test('los líquidos: se cargan en ml, con su densidad (leche 1,03; aceite 0,92; yogures 1,05)', () => {
    const liquidos = ALIMENTOS_CASEROS.filter((a) => a.liquido).map((a) => [a.id.slice(7), a.densidad]);
    expect(Object.fromEntries(liquidos)).toEqual({
      'leche-entera': 1.03,
      'leche-descremada': 1.03,
      'cafe-con-leche': 1,
      'mate-cocido-leche': 1,
      'mate-cocido': 1,
      'jugo-naranja': 1,
      'gaseosa-cola': 1,
      'gaseosa-cola-light': 1,
      aceite: 0.92,
      'yogur-entero': 1.05,
      'yogur-descremado': 1.05,
      'yogur-frutado': 1.05,
    });
  });

  test('con densidad pero no líquidos: para pasar cucharadas y tazas a gramos', () => {
    expect(casera('miel')).toMatchObject({ densidad: 1.4 });
    expect(casera('dulce-leche')).toMatchObject({ densidad: 1.3 });
    expect(casera('arroz')).toMatchObject({ densidad: 0.8 });
    expect(casera('avena')).toMatchObject({ densidad: 0.35 });
    for (const id of ['miel', 'dulce-leche', 'arroz', 'avena', 'yogur-griego']) expect(casera(id).liquido).toBeUndefined();
    // lo que no se sirve con cuchara ni taza, sin densidad
    for (const id of ['milanesa-carne-frita', 'banana', 'pizza-muzzarella']) expect(casera(id).densidad).toBeUndefined();
  });

  test('todas las densidades en rango, y cada líquido con la suya', () => {
    for (const a of ALIMENTOS_CASEROS) {
      if (a.densidad !== undefined) {
        expect(a.densidad).toBeGreaterThanOrEqual(LIMITES_DENSIDAD.min);
        expect(a.densidad).toBeLessThanOrEqual(LIMITES_DENSIDAD.max);
      }
      if (a.liquido) expect(a.densidad).toBeDefined();
    }
  });

  test('las porciones propias cuadran con la densidad (cucharada de 15 ml, ±25 %)', () => {
    // aceite 13,5 g, mayonesa 14 g, miel 21 g, dulce de leche 20 g…
    for (const id of ['aceite', 'mayonesa', 'miel', 'dulce-leche', 'manteca', 'queso-crema', 'queso-rallado']) {
      const a = casera(id);
      const cucharada = a.porciones.find((p) => p.nombre === 'cucharada')!;
      expect(Math.abs(cucharada.gramos / 15 - a.densidad!) / a.densidad!).toBeLessThan(0.25);
    }
  });

  test('lo guardado: se conservan; una densidad rota no se usa y sin densidad no es líquido', () => {
    const leche = casera('leche-entera');
    expect(leerAlimento(JSON.parse(JSON.stringify(leche)))).toEqual(leche);
    const [base] = ALIMENTOS_CASEROS;
    for (const densidad of [0, 0.05, 3, '1', NaN]) {
      const leido = leerAlimento({ ...base, densidad, liquido: true });
      expect(leido).not.toBeNull();
      expect(leido).not.toHaveProperty('densidad');
      expect(leido).not.toHaveProperty('liquido');
    }
    expect(leerAlimento({ ...base, densidad: 1, liquido: 'sí' })).toEqual({ ...base, densidad: 1 });
  });
});

describe('más porciones en los caseros', () => {
  // Gramos de las porciones de USDA SR Legacy (1 cup, 1 tbsp, small / large…).
  // TODO: a verificar con FoodData Central (la API estaba limitada al cargarlos).
  const porciones = (id: string) =>
    Object.fromEntries(ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!.porciones.map((p) => [p.nombre, p.gramos]));

  test('tazas de lo que se sirve a granel, que ganan a la taza genérica (arroz: 158 g, no 192)', () => {
    expect(porciones('arroz')).toEqual({ plato: 200, taza: 158 });
    expect(porciones('fideos')).toMatchObject({ taza: 140 });
    expect(porciones('lentejas')).toMatchObject({ taza: 198 });
    expect(porciones('garbanzos')).toMatchObject({ taza: 164 });
    expect(porciones('avena')).toMatchObject({ taza: 81 });
    expect(porciones('pure')).toMatchObject({ taza: 210 });
    expect(porciones('azucar')).toEqual({ cucharadita: 4, cucharada: 12.5 });
    expect(porciones('queso-rallado')).toEqual({ cucharada: 5, cucharadita: 2 });
  });

  test('frutas y verduras: chica y grande, o por unidad', () => {
    expect(porciones('banana')).toEqual({ banana: 120, 'banana chica': 101, 'banana grande': 136 });
    expect(porciones('manzana')).toEqual({ manzana: 180, 'manzana chica': 149, 'manzana grande': 223 });
    expect(porciones('naranja')).toEqual({ naranja: 150, 'naranja grande': 184 });
    expect(porciones('tomate')).toEqual({ tomate: 120, 'tomate chico': 91, 'tomate grande': 182 });
    expect(porciones('frutillas')).toEqual({ taza: 150, frutilla: 12 });
    expect(porciones('uvas')).toEqual({ 'racimo chico': 100, uva: 5 });
    expect(porciones('almendras')).toEqual({ puñado: 30, almendra: 1.2 });
  });

  test('van al final: la porción inicial no cambia (1 banana de 120 g, 1 plato de arroz)', () => {
    for (const id of ['banana', 'arroz', 'tomate']) {
      expect(cantidadInicial(ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!)).toEqual({
        modo: 'unidades',
        unidades: 1,
        porcion: 0,
      });
    }
    expect(ALIMENTOS_CASEROS.find((c) => c.id === 'casera:banana')!.porciones[0].gramos).toBe(120);
  });
});

test('aceite, manteca, mayonesa y salsas, por cucharada y cucharadita', () => {
  for (const id of ['aceite', 'manteca', 'mayonesa', 'salsa-tomate', 'salsa-blanca', 'salsa-golf']) {
    const a = ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`);
    expect(a?.porciones.map((p) => p.nombre).sort()).toEqual(['cucharada', 'cucharadita']);
  }
});

describe('buscarCaseras', () => {
  test('sin importar tildes ni mayúsculas', () => {
    expect(nombres(buscarCaseras('ÑOQUIS'))).toEqual(['Ñoquis de papa']);
    expect(nombres(buscarCaseras('pure'))).toContain('Puré de papas');
  });

  test('todas las palabras, en cualquier orden', () => {
    expect(nombres(buscarCaseras('pollo milanesa'))).toEqual(['Milanesa de pollo al horno', 'Milanesa de pollo frita']);
  });

  test('primero las que empiezan con lo buscado', () => {
    const r = nombres(buscarCaseras('queso'));
    expect(r[0].startsWith('Queso')).toBe(true);
    expect(r).toContain('Tarta de queso');
  });

  test('vacío o sin coincidencias', () => {
    expect(buscarCaseras('  ')).toEqual([]);
    expect(buscarCaseras('sushi')).toEqual([]);
  });
});

describe('sinónimos y orden por coincidencia', () => {
  const casera = (id: string) => ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!;
  const propio = (nombre: string, extra: Partial<Alimento> = {}): Alimento => ({
    ...sinSinonimos(casera('gaseosa-cola')),
    id: `propio:${nombre}`,
    nombre,
    origen: 'propio',
    ...extra,
  });

  test('sin guiones ni signos: "Coca-Cola" es "coca cola"', () => {
    expect(textoBusqueda('Coca-Cola  Zero')).toBe('coca cola zero');
    expect(textoBusqueda('Levité (pomelo)')).toBe('levite pomelo');
  });

  test('"coca" encuentra la gaseosa cola de los caseros por su sinónimo', () => {
    expect(nombres(buscarCaseras('coca'))).toEqual(['Gaseosa cola (promedio)', 'Gaseosa cola zero (promedio)']);
    expect(nombres(buscarCaseras('coca zero'))).toEqual(['Gaseosa cola zero (promedio)']);
    expect(nombres(buscarCaseras('coca light'))).toEqual(['Gaseosa cola zero (promedio)']);
    expect(nombres(buscarCaseras('Coca-Cola'))[0]).toBe('Gaseosa cola (promedio)');
  });

  test('qué tan bien coincide: exacto (también sin espacios), empieza, todas las palabras', () => {
    const sevenUp = propio('7Up Lima Limón', { sinonimos: ['7up', 'seven up'] });
    expect(coincidencia(sevenUp, '7 up')).toBe(0);
    expect(coincidencia(sevenUp, 'Seven Up')).toBe(0);
    expect(coincidencia(sevenUp, '7up lima')).toBe(1);
    expect(coincidencia(sevenUp, 'limon')).toBe(2);
    expect(coincidencia(propio('Agua', { marca: 'Villavicencio' }), 'agua villavicencio')).toBe(2); // por la marca
    expect(coincidencia(sevenUp, 'sprite')).toBeNull();
    expect(coincidencia(sevenUp, '  ')).toBeNull();
  });

  test('entre los que coinciden bien, primero lo creado por el usuario, después lo de marca y al final las caseras', () => {
    const lista = [
      casera('gaseosa-cola-light'),
      propio('Coca cola de la abuela'),
      casera('gaseosa-cola'),
      { ...propio('Coca-Cola Zero'), origen: 'envasado' as const, marca: 'Coca-Cola' },
      propio('Coca'),
      propio('Alfajor de coca'),
    ];
    expect(nombres(buscarAlimentos('coca', lista))).toEqual([
      'Coca', // propio, exacto
      'Coca cola de la abuela', // propio, empieza con "coca"
      'Coca-Cola Zero', // de marca, empieza con "coca"
      'Gaseosa cola (promedio)', // casera, exacto por sinónimo
      'Gaseosa cola zero (promedio)', // casera, empieza con "coca" por "coca light"
      'Alfajor de coca', // sólo tiene la palabra: al final, aunque sea propio
    ]);
  });

  test('con límite', () => {
    expect(buscarAlimentos('milanesa', ALIMENTOS_CASEROS, 2)).toHaveLength(2);
  });

  test('los sinónimos no se guardan con el alimento', () => {
    const cola = casera('gaseosa-cola');
    expect(cola.sinonimos).toContain('coca');
    expect(sinSinonimos(cola)).not.toHaveProperty('sinonimos');
    expect(leerAlimento(cola)).not.toHaveProperty('sinonimos');
    const sinNada = casera('banana');
    expect(sinSinonimos(sinNada)).toBe(sinNada);
  });
});

test('subtítulo: origen y kcal cada 100 g', () => {
  const [milanesa] = buscarCaseras('milanesa de carne al horno');
  expect(subtituloAlimento(milanesa)).toBe('Casera · 216 kcal / 100 g');
  expect(subtituloAlimento({ ...milanesa, origen: 'envasado', marca: 'Arcor' })).toBe('Arcor · 216 kcal / 100 g');
  expect(subtituloAlimento({ ...milanesa, origen: 'propio' })).toBe('Creado por vos · 216 kcal / 100 g');
  expect(subtituloAlimento({ ...milanesa, origen: 'estimado' })).toBe('Aproximado · 216 kcal / 100 g');
  expect(subtituloAlimento({ ...milanesa, origen: 'propio', marca: 'Lay’s' })).toBe(
    'Lay’s · creado por vos · 216 kcal / 100 g',
  );
});

test('subtítulo de los líquidos: kcal cada 100 ml, con su densidad', () => {
  const leche = ALIMENTOS_CASEROS.find((c) => c.id === 'casera:leche-entera')!;
  expect(subtituloAlimento(leche)).toBe(`Casera · ${Math.round(leche.kcal * 1.03)} kcal / 100 ml`);
  const coca: Alimento = { ...leche, origen: 'envasado', marca: 'Coca-Cola', kcal: 30, densidad: 1 };
  expect(subtituloAlimento(coca)).toBe('Coca-Cola · 30 kcal / 100 ml');
  // con densidad pero sin ser líquido (la miel): cada 100 g
  const miel = ALIMENTOS_CASEROS.find((c) => c.id === 'casera:miel')!;
  expect(subtituloAlimento(miel)).toMatch(/kcal \/ 100 g$/);
});

test('solo los estimados son aproximados', () => {
  const [base] = ALIMENTOS_CASEROS;
  expect(esAproximado({ ...base, origen: 'estimado' })).toBe(true);
  for (const origen of ['casera', 'envasado', 'propio'] as const) expect(esAproximado({ ...base, origen })).toBe(false);
});

describe('leerAlimento', () => {
  const [base] = ALIMENTOS_CASEROS;
  test('descarta lo que no es válido', () => {
    expect(leerAlimento(null)).toBeNull();
    expect(leerAlimento({ ...base, nombre: ' ' })).toBeNull();
    expect(leerAlimento({ ...base, origen: 'otro' })).toBeNull();
    expect(leerAlimento({ ...base, kcal: -1 })).toBeNull();
    expect(leerAlimento({ ...base, proteinas: 120 })).toBeNull();
    expect(leerAlimento({ ...base, porciones: [{ nombre: 'x', plural: 'xs', gramos: 0 }] })).toBeNull();
  });

  test('acepta los estimados por el coach', () => {
    const estimado = { ...base, id: 'estimado:empanada de carne', origen: 'estimado' as const };
    expect(leerAlimento(estimado)).toEqual(estimado);
  });
});
