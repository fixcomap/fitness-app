import caseras from '../../data/alimentosCaseros.json';
import {
  ALIMENTOS_CASEROS,
  buscarCaseras,
  esAproximado,
  leerAlimento,
  normalizar,
  subtituloAlimento,
  type Alimento,
} from './alimentos';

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
    for (const a of ALIMENTOS_CASEROS) expect(leerAlimento(a)).toEqual(a);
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
