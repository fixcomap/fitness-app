import comunesJson from '../../data/comunesArgentina.json';
import lista from '../../../scripts/comunes-argentina.lista.json';
import { buscarAlimentos, ALIMENTOS_CASEROS, leerAlimento, type Alimento } from './alimentos';
import { ALIMENTOS_COMUNES, alimentoComun, fuenteComun, idComun } from './comunes';
import {
  armarResultados,
  BUSQUEDA_VACIA,
  claveFila,
  claveItem,
  filasBuscador,
  identidadProducto,
  mismoProducto,
  TITULO_OPEN_FOOD_FACTS,
  type FilaBuscador,
  type ItemResultado,
} from './openFoodFacts';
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
    const traviata = comunesJson.find((c) => c.nombre === 'Traviata')!;
    expect(traviata.verificado).toBeUndefined();
    expect(comun('Traviata').fuente).toBe(`Open Food Facts (licencia ODbL), revisado: producto ${traviata.codigo}`);
    expect(comun('Oreo').fuente).toBe(
      'Etiqueta verificada a mano (ficha argentina de Open Food Facts (7622300864934): 490 kcal, 5,5 g de proteínas, 65 g de carbohidratos y 23 g de grasas cada 100 g; 2026-12-07)',
    );
  });

  test('un verificado sin código de barras entra igual, con id por nombre (se busca por nombre)', () => {
    const yogur = comun('La Serenísima Yogur Cremoso Vainilla');
    expect(yogur).toMatchObject({ id: 'comun:la-serenisima-yogur-cremoso-vainilla', codigo: null, origen: 'envasado' });
    expect(yogur.fuente).toMatch(/^Etiqueta verificada a mano \(web oficial de La Serenísima/);
    expect(nombres(locales('yogur cremoso vainilla'))).toContain('La Serenísima Yogur Cremoso Vainilla');
    expect(idComun({ codigo: null, nombre: 'Ñandú Ácido Ü' })).toBe('comun:nandu-acido-u');
    expect(idComun({ codigo: '7790895000997', nombre: 'Coca-Cola' })).toBe('off:7790895000997');
  });

  test('las bebidas son líquidas con densidad 1 (los valores son cada 100 ml) y arrancan en ml', () => {
    const coca = comun('Coca-Cola Sabor Original');
    expect(coca).toMatchObject({ liquido: true, densidad: 1 });
    expect(coca.porciones).toEqual([{ nombre: 'vaso', plural: 'vasos', gramos: 200, estimada: false }]);
    expect(cantidadInicial(coca)).toEqual({ modo: 'ml', ml: 200, litros: false });
    expect(gramosDe(coca, { modo: 'ml', ml: 200, litros: false })).toBe(200); // 60 kcal, como la etiqueta
    const bebible = (a: Alimento) => /bebible/i.test(a.nombre);
    for (const a of ALIMENTOS_COMUNES) {
      if (a.liquido && !bebible(a)) expect([a.nombre, a.densidad]).toEqual([a.nombre, 1]);
    }
  });

  test('los yogures bebibles van en ml como la leche: valores cada 100 g y densidad 1,05', () => {
    const bebibles = ALIMENTOS_COMUNES.filter((a) => /bebible/i.test(a.nombre));
    expect(bebibles.length).toBeGreaterThanOrEqual(2);
    for (const a of bebibles) expect([a.nombre, a.liquido, a.densidad]).toEqual([a.nombre, true, 1.05]);
    const yogur = comun('La Serenísima Yogur Bebible Vainilla');
    expect(yogur.kcal).toBe(52); // cada 100 g, como la etiqueta
    expect(yogur.porciones).toEqual([{ nombre: 'vaso', plural: 'vasos', gramos: 210, estimada: false }]);
    expect(cantidadInicial(yogur)).toEqual({ modo: 'ml', ml: 200, litros: false });
    const gramos = gramosDe(yogur, { modo: 'ml', ml: 200, litros: false });
    expect(gramos).toBe(210);
    expect(Math.round((yogur.kcal * gramos) / 100)).toBe(109); // 200 ml ≈ 210 g ≈ 109 kcal
    // En la lista del script también: los de Open Food Facts que entren salen igual.
    for (const p of lista.filter((x) => x.categoria === 'yogur' && /bebible/i.test(x.nombre))) {
      expect([p.nombre, p.liquido, p.densidad]).toEqual([p.nombre, true, 1.05]);
    }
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

  test('"coca": la Coca-Cola Zero, segunda; y por sus sinónimos, primera', () => {
    expect(nombres(locales('coca')).slice(0, 2)).toEqual(['Coca-Cola Sabor Original', 'Coca-Cola Zero']);
    for (const q of ['coca zero', 'coca cero', 'coca sin azúcar', 'Coca-Cola Zero']) {
      expect([q, nombres(locales(q))[0]]).toEqual([q, 'Coca-Cola Zero']);
    }
  });

  test('"coca zero": la Coca-Cola Zero antes que la gaseosa cola zero (promedio) de las caseras', () => {
    const r = nombres(locales('coca zero'));
    expect(r[0]).toBe('Coca-Cola Zero');
    expect(r.indexOf('Gaseosa cola zero (promedio)')).toBeGreaterThan(0);
    const coca = nombres(locales('coca'));
    expect(coca.indexOf('Gaseosa cola zero (promedio)')).toBeGreaterThan(coca.indexOf('Coca-Cola Zero'));
  });

  test('la Coca-Cola Zero, verificada: 0 kcal, líquida, vaso de 200 ml', () => {
    const zero = ALIMENTOS_COMUNES.find((a) => a.codigo === '7790895067570')!;
    expect(zero).toMatchObject({ nombre: 'Coca-Cola Zero', marca: 'Coca-Cola', kcal: 0, proteinas: 0, carbos: 0, grasas: 0 });
    expect(zero).toMatchObject({ liquido: true, densidad: 1 });
    expect(zero.porciones[0]).toMatchObject({ gramos: 200 });
    expect(zero.fuente).toMatch(/Open Food Facts/);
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
    expect(items).toEqual({ principales: [{ tipo: 'alimento', alimento: coca }], mas: [], locales: 1 });
  });
});

describe('los resultados de Open Food Facts que ya representa un común', () => {
  const off = (codigo: string, nombre: string, marca: string | null, kcal: number): Alimento => ({
    id: `off:${codigo}`,
    nombre,
    origen: 'envasado',
    marca,
    codigo,
    imagen: null,
    kcal,
    proteinas: 0,
    carbos: kcal / 4,
    grasas: 0,
    porciones: [],
    fuente: 'Open Food Facts',
    densidad: 1,
    liquido: true,
  });
  const ids = (items: readonly ItemResultado[]) => items.map(claveItem);

  test('"coca": la Coca de "Cocacola" y las Coca-Cola Zero de Open Food Facts no se muestran; la light, sí', () => {
    const argentina = {
      alimentos: [
        off('7790895000782', 'Coca', 'Cocacola', 42),
        off('7790895001001', 'Coca Cola Zero', 'Coca Cola', 0),
        off('7790895001002', 'Coca-Cola Sin Azúcar 1.5 L', 'Coca-Cola', 0.2),
        off('7790895000430', 'Coca Cola Light', 'Coca-Cola', 0.4),
        off('7790895001003', 'Coca-Cola Sabor Original 2,25 l', 'coca-cola', 42),
      ],
      sinDatos: [{ codigo: '7790895640841', nombre: 'Coca zero', marca: 'Coca-Cola', imagen: null }],
    };
    const r = armarResultados(locales('coca'), argentina, BUSQUEDA_VACIA);
    const deLaBusqueda = new Set([...argentina.alimentos.map((a) => a.id), 'sin-datos:7790895640841']);
    expect(ids(r.principales).slice(0, 2)).toEqual(['off:7790895000997', 'off:7790895067570']);
    expect(ids([...r.principales, ...r.mas]).filter((id) => deLaBusqueda.has(id))).toEqual(['off:7790895000430']);
  });

  test('la misma marca escrita distinto', () => {
    const mismo = (a: [string, string], b: [string, string]) =>
      mismoProducto(identidadProducto(...a), identidadProducto(...b));
    for (const marca of ['Cocacola', 'Coca Cola', 'Coca-Cola', 'COCA-COLA']) {
      expect([marca, mismo(['Coca', marca], ['Coca-Cola Sabor Original', 'Coca-Cola'])]).toEqual([marca, true]);
      expect([marca, mismo(['Coca Zero', marca], ['Coca-Cola Zero', 'Coca-Cola'])]).toEqual([marca, true]);
      expect([marca, mismo(['Coca', marca], ['Coca-Cola Zero', 'Coca-Cola'])]).toEqual([marca, false]);
    }
    expect(mismo(['Coca-Cola Light', 'Coca-Cola'], ['Coca-Cola Zero', 'Coca-Cola'])).toBe(false);
    expect(mismo(['Quilmes', 'Quilmes'], ['Quilmes Clásica', 'Quilmes'])).toBe(true);
    expect(mismo(['Sprite', 'Coca-Cola'], ['Coca-Cola Sabor Original', 'Coca-Cola'])).toBe(false);
  });
});

describe('"Más resultados (Open Food Facts)"', () => {
  test('el título dice de dónde salen (también sin conexión, con la base de Argentina)', () => {
    expect(TITULO_OPEN_FOOD_FACTS).toBe('Más resultados (Open Food Facts)');
  });

  const deInternet: Alimento = {
    ...comun('Coca-Cola Sabor Original'),
    id: 'off:7790895000430',
    codigo: '7790895000430',
    nombre: 'Coca Cola Light',
    sinonimos: undefined,
  };
  const sinDatos = { codigo: '7790895999999', nombre: 'Coca Cola Café', marca: 'Coca-Cola', imagen: null };
  const textos = (filas: FilaBuscador[]) =>
    filas.map((f) => (f.tipo === 'titulo' ? `# ${f.texto}` : f.tipo === 'alimento' ? f.alimento.nombre : f.producto.nombre));

  test('con resultados locales buenos, los de internet van abajo, bajo el título (y lo de "Ver más" también)', () => {
    const r = armarResultados(locales('coca'), { alimentos: [deInternet], sinDatos: [sinDatos] }, BUSQUEDA_VACIA);
    const filas = textos(filasBuscador(r, 'coca', false));
    const titulo = filas.indexOf(`# ${TITULO_OPEN_FOOD_FACTS}`);
    expect(filas.slice(0, 2)).toEqual(['Coca-Cola Sabor Original', 'Coca-Cola Zero']);
    expect(titulo).toBe(r.locales);
    expect(filas.slice(titulo + 1)).toEqual(['Coca Cola Light']);
    expect(textos(filasBuscador(r, 'coca', true)).slice(titulo + 1)).toEqual(['Coca Cola Light', 'Coca Cola Café']);
  });

  test('sin locales buenos (o sin nada de internet), sin título', () => {
    // "cola light": ningún local se llama así ni empieza con eso (sólo tienen las palabras)
    const flojos = buscarAlimentos('cola light', [...ALIMENTOS_CASEROS, ...ALIMENTOS_COMUNES], 40);
    const r = armarResultados(flojos, { alimentos: [deInternet], sinDatos: [] }, BUSQUEDA_VACIA);
    expect(textos(filasBuscador(r, 'cola light', false))).not.toContain(`# ${TITULO_OPEN_FOOD_FACTS}`);
    const soloLocales = armarResultados(locales('coca'), BUSQUEDA_VACIA, BUSQUEDA_VACIA);
    expect(textos(filasBuscador(soloLocales, 'coca', false))).not.toContain(`# ${TITULO_OPEN_FOOD_FACTS}`);
    expect(claveFila({ tipo: 'titulo', texto: TITULO_OPEN_FOOD_FACTS })).toBe(`titulo:${TITULO_OPEN_FOOD_FACTS}`);
  });
});
