// Con respuestas reales de Open Food Facts guardadas en __fixtures__ (sin internet).
import busquedaAlfajor from './__fixtures__/off-busqueda-alfajor.json';
import productoBonobon from './__fixtures__/off-producto-bonobon.json';
import productoNoExiste from './__fixtures__/off-producto-no-existe.json';
import productoOk from './__fixtures__/off-producto-ok.json';
import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import { cantidadInicial, textoCantidad } from './porciones';
import {
  alimentoDesdeOff,
  esLiquidoOff,
  buscarGuardados,
  duracionCacheCodigo,
  errorLimite,
  esErrorLimite,
  esRespuestaLimite,
  guardarCache,
  leerCache,
  MAXIMO_CACHE,
  type CacheOff,
  buscarPorCodigo,
  codigoValido,
  armarResultados,
  BUSQUEDA_VACIA,
  claveItem,
  claveProducto,
  textoVerMas,
  type ItemResultado,
  consultaBusqueda,
  etiquetaMarca,
  leerMarca,
  leerPorcionOff,
  leerProductosGuardados,
  leerRespuestaBusqueda,
  leerRespuestaProducto,
  recordarProducto,
  urlBusqueda,
  urlProducto,
} from './openFoodFacts';

test('código de barras válido', () => {
  expect(codigoValido('7790040613607')).toBe(true);
  expect(codigoValido('77958341')).toBe(true);
  expect(codigoValido('1234')).toBe(false);
  expect(codigoValido('77958a41')).toBe(false);
});

test('direcciones', () => {
  expect(urlProducto('7790040613607')).toMatch(
    /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/7790040613607\.json\?fields=code,/,
  );
  const ar = new URL(urlBusqueda('alfajor', true));
  expect(ar.host).toBe('search.openfoodfacts.org');
  expect(ar.searchParams.get('q')).toBe('((alfajor) OR brands:"alfajor") AND countries:"en:argentina"');
  expect(new URL(urlBusqueda('alfajor', false)).searchParams.get('q')).toBe('(alfajor) OR brands:"alfajor"');
});

test('marca como la guarda Open Food Facts', () => {
  expect(etiquetaMarca('La Serenísima')).toBe('la-serenisima');
  expect(etiquetaMarca("Lay's")).toBe('lay-s');
  expect(etiquetaMarca('  ')).toBe('');
});

describe('consulta de búsqueda', () => {
  test('una palabra: también como marca', () => {
    expect(consultaBusqueda('Casancrem')).toBe('(casancrem) OR brands:"casancrem"');
  });

  test('sin apóstrofos ni espacios', () => {
    expect(consultaBusqueda("Lay's")).toBe(`(lay's) OR (lays) OR brands:"lay-s" OR brands:"lays"`);
    expect(consultaBusqueda('lay s').split(' OR ')).toEqual(expect.arrayContaining(['(lays)', 'brands:"lays"']));
  });

  test('producto + marca, en los dos órdenes', () => {
    const partes = consultaBusqueda('manteca la serenisima').split(' OR ');
    expect(partes[0]).toBe('(manteca la serenisima)');
    expect(partes).toContain('(manteca brands:"la-serenisima")');
    expect(partes).toContain('(la serenisima brands:"manteca")');
    expect(partes).toContain('(manteca la brands:"serenisima")');
    expect(consultaBusqueda('papas krachitos').split(' OR ')).toContain('(papas brands:"krachitos")');
  });

  test('sin operadores de la búsqueda', () => {
    expect(consultaBusqueda('alfajor "x"').startsWith('(alfajor x)')).toBe(true);
    expect(consultaBusqueda('coca-cola:*').startsWith('(coca cola)')).toBe(true);
    expect(consultaBusqueda('a\\b (c)').startsWith('(a b c)')).toBe(true);
    // "or" escrito por el usuario queda en minúsculas: no es un operador
    expect(consultaBusqueda('pan OR queso').startsWith('(pan or queso)')).toBe(true);
    expect(consultaBusqueda(' "" ')).toBe('');
  });

  test('con más de 5 palabras no se parte', () => {
    expect(consultaBusqueda('uno dos tres cuatro cinco').split(' OR ')).toHaveLength(12);
    expect(consultaBusqueda('uno dos tres cuatro cinco seis').split(' OR ')).toHaveLength(4);
  });
});

test('marca', () => {
  expect(leerMarca('Arcor, Prestopronta')).toBe('Arcor');
  expect(leerMarca(['xx:bon-o-bon', 'xx:Arcor'])).toBe('Bon o bon');
  expect(leerMarca(['vimar'])).toBe('Vimar');
  expect(leerMarca(undefined)).toBeNull();
});

test('porción declarada en el envase', () => {
  expect(leerPorcionOff('1 alfajor (40 g)', 40)).toEqual({
    nombre: 'alfajor',
    plural: 'alfajores',
    gramos: 40,
    estimada: false,
  });
  expect(leerPorcionOff('1 galletita (8 g)', '8')).toEqual({
    nombre: 'galletita',
    plural: 'galletitas',
    gramos: 8,
    estimada: false,
  });
  expect(leerPorcionOff('60.0g', 60)).toEqual({ nombre: 'porción', plural: 'porciones', gramos: 60, estimada: false });
  expect(leerPorcionOff('60.0g', 0)).toBeNull();
  expect(leerPorcionOff(undefined, undefined)).toBeNull();
});

describe('producto por código', () => {
  test('encontrado: kcal y macros cada 100 g, con su porción', () => {
    expect(leerRespuestaProducto(productoOk)).toEqual({
      tipo: 'encontrado',
      alimento: {
        id: 'off:77958341',
        nombre: 'Alfajor',
        origen: 'envasado',
        marca: 'Vimar',
        codigo: '77958341',
        imagen: null,
        kcal: 355,
        proteinas: 5.8,
        carbos: 60,
        grasas: 10.3,
        porciones: [{ nombre: 'porción', plural: 'porciones', gramos: 60, estimada: false }],
        fuente: 'Open Food Facts',
      },
    });
  });

  test('con nombre en castellano, imagen y porción con nombre', () => {
    const r = leerRespuestaProducto(productoBonobon);
    expect(r.tipo).toBe('encontrado');
    if (r.tipo !== 'encontrado') return;
    expect(r.alimento).toMatchObject({ nombre: 'Alfajor Blanco', marca: 'Bon o Bon', kcal: 507 });
    expect(r.alimento.imagen).toMatch(/^https:\/\/images\.openfoodfacts\.org\//);
    expect(r.alimento.porciones[0]).toMatchObject({ nombre: 'alfajor', gramos: 40 });
  });

  test('no existe', () => {
    expect(leerRespuestaProducto(productoNoExiste)).toEqual({ tipo: 'no-encontrado' });
    expect(leerRespuestaProducto('<html>')).toEqual({ tipo: 'no-encontrado' });
  });

  test('sin kcal: no es un alimento, pero trae nombre, marca y código para completarlo', () => {
    const sinKcal = structuredClone(productoOk);
    delete (sinKcal.product.nutriments as Record<string, unknown>)['energy-kcal_100g'];
    expect(leerRespuestaProducto(sinKcal)).toEqual({
      tipo: 'sin-kcal',
      producto: { codigo: '77958341', nombre: 'Alfajor', marca: 'Vimar', imagen: null },
    });
  });

  test('sin nombre o con valores imposibles no es válido', () => {
    expect(alimentoDesdeOff({ ...productoOk.product, product_name: ' ' })).toBeNull();
    expect(
      alimentoDesdeOff({ ...productoOk.product, nutriments: { ...productoOk.product.nutriments, fat_100g: 150 } }),
    ).toBeNull();
  });
});

describe('envasados en ml (bebidas)', () => {
  // Una gaseosa de 1,5 L, con la porción "1 vaso (200 ml)" y los valores cada 100 ml.
  const gaseosa = {
    ...productoOk.product,
    code: '7790895000997',
    product_name: 'Gaseosa sabor cola',
    nutriments: { 'energy-kcal_100g': 42, proteins_100g: 0, carbohydrates_100g: 10.6, fat_100g: 0 },
    quantity: '1,5 L',
    product_quantity_unit: 'ml',
    serving_size: '1 vaso (200 ml)',
    serving_quantity: 200,
    serving_quantity_unit: 'ml',
  };

  test('se piden los campos de la unidad del envase', () => {
    const campos = new URL(urlProducto('7790895000997')).searchParams.get('fields')!.split(',');
    expect(campos).toEqual(expect.arrayContaining(['quantity', 'product_quantity_unit', 'serving_quantity_unit']));
  });

  test('líquido si la unidad del envase o de la porción es de volumen, o si el contenido dice ml o L', () => {
    for (const p of [
      { product_quantity_unit: 'ml' },
      { product_quantity_unit: 'L' },
      { serving_quantity_unit: 'ml' },
      { quantity: '1,5 L' },
      { quantity: '500 ml' },
      { quantity: '1 litro' },
      { quantity: '2.25 lts' },
      { quantity: '33 cl' },
    ]) {
      expect(esLiquidoOff(p)).toBe(true);
    }
    for (const p of [{}, { quantity: '500 g' }, { quantity: '1 kg' }, { product_quantity_unit: 'g' }, { quantity: '1 lb' }, { quantity: 'leche' }]) {
      expect(esLiquidoOff(p)).toBe(false);
    }
  });

  test('una bebida queda líquida, con densidad 1, y se propone en ml (el vaso de su porción)', () => {
    const a = alimentoDesdeOff(gaseosa)!;
    expect(a).toMatchObject({ nombre: 'Gaseosa sabor cola', kcal: 42, densidad: 1, liquido: true });
    expect(a.porciones).toEqual([{ nombre: 'vaso', plural: 'vasos', gramos: 200, estimada: false }]);
    expect(cantidadInicial(a)).toEqual({ modo: 'ml', ml: 200, litros: false });
    expect(textoCantidad(a, cantidadInicial(a))).toBe('200 ml');
    // sin porción declarada: un vaso de 200 ml
    expect(cantidadInicial(alimentoDesdeOff({ ...gaseosa, serving_size: '', serving_quantity: '' })!)).toEqual({
      modo: 'ml',
      ml: 200,
      litros: false,
    });
  });

  test('lo que viene en gramos no cambia (el alfajor), y lo guardado se lee igual', () => {
    const alfajor = alimentoDesdeOff(productoOk.product)!;
    expect(alfajor).not.toHaveProperty('liquido');
    expect(alfajor).not.toHaveProperty('densidad');
    const bebida = alimentoDesdeOff(gaseosa)!;
    expect(leerProductosGuardados(JSON.parse(JSON.stringify([bebida])))).toEqual([bebida]);
  });
});

describe('búsqueda', () => {
  test('los productos con kcal y, aparte, los que no las tienen', () => {
    // De los 6 resultados, 2 vienen sin kcal (Milka Oreo y Bon o Bon).
    const r = leerRespuestaBusqueda(busquedaAlfajor);
    expect(r.alimentos.map((a) => a.codigo)).toEqual(['77965134', '77958341', '7798196060047', '77957023']);
    expect(r.alimentos[1]).toMatchObject({ nombre: 'Alfajor', marca: 'Vimar', kcal: 355 });
    expect(r.sinDatos).toEqual([
      expect.objectContaining({ codigo: '7622300835620', nombre: 'Alfajor Milka Oreo', marca: 'Milka' }),
      expect.objectContaining({ codigo: '7790040613607', nombre: 'Alfajor Blanco', marca: 'Bon o bon' }),
    ]);
  });

  test('sin datos y sin nombre, o sin código válido, no se muestra', () => {
    const hits = [
      { code: '7790040613607', product_name: ' ' },
      { code: '12', product_name: 'Alfajor' },
    ];
    expect(leerRespuestaBusqueda({ hits }).sinDatos).toEqual([]);
  });

  test('respuesta rota o con error', () => {
    expect(leerRespuestaBusqueda(null)).toEqual(BUSQUEDA_VACIA);
    expect(leerRespuestaBusqueda({ errors: [{ title: 'QueryCheckError' }] })).toEqual(BUSQUEDA_VACIA);
  });
});

describe('resultados del buscador', () => {
  const { alimentos, sinDatos } = leerRespuestaBusqueda(busquedaAlfajor);
  const [a, b, c] = alimentos;
  const [milka, bonobon] = sinDatos;
  const claves = (items: readonly ItemResultado[]) => items.map(claveItem);

  test('locales primero, después Argentina y el mundo, sin repetir; los sin datos detrás de "Ver más"', () => {
    const [casera] = ALIMENTOS_CASEROS;
    const { principales, mas } = armarResultados(
      [casera],
      { alimentos: [a, b], sinDatos: [milka] },
      { alimentos: [b, c], sinDatos: [milka, bonobon] },
    );
    expect(claves(principales)).toEqual([casera.id, a.id, b.id, c.id]);
    expect(claves(mas)).toEqual(['sin-datos:7622300835620', 'sin-datos:7790040613607']);
    expect(mas[0]).toEqual({ tipo: 'sin-datos', producto: milka });
    expect(textoVerMas(mas)).toBe('Ver más (2 sin datos)');
  });

  test('un producto sin datos ya guardado (creado o pedido por código) aparece con sus datos, arriba', () => {
    const creado: Alimento = { ...a, id: 'propio:x', origen: 'propio', codigo: milka.codigo };
    const r = armarResultados([], { alimentos: [], sinDatos: [milka, bonobon] }, BUSQUEDA_VACIA, [creado]);
    expect(claves(r.principales)).toEqual(['propio:x']);
    expect(claves(r.mas)).toEqual(['sin-datos:7790040613607']);
  });

  test('un propio con el mismo código que un producto de Open Food Facts va una sola vez', () => {
    const creado: Alimento = { ...a, id: 'propio:y', origen: 'propio' };
    expect(claves(armarResultados([creado], { alimentos: [a, b], sinDatos: [] }, BUSQUEDA_VACIA).principales)).toEqual([
      'propio:y',
      b.id,
    ]);
  });

  describe('repetidos por nombre y marca', () => {
    const coca = (codigo: string, nombre: string, marca: string | null, extra: Partial<Alimento> = {}): Alimento => ({
      ...a,
      id: `off:${codigo}`,
      codigo,
      nombre,
      marca,
      porciones: [],
      imagen: null,
      ...extra,
    });

    test('la misma clave sin importar mayúsculas, signos, orden ni palabras repetidas', () => {
      expect(claveProducto('Coca cola', 'Coca-Cola')).toBe('coca cola');
      expect(claveProducto('COCA COLA', 'coca')).toBe('coca cola');
      expect(claveProducto('Coca-Cola Zero', 'Coca-Cola')).toBe('coca cola zero');
    });

    test('Coca Cola / Coca cola / COCA COLA: uno solo, en el lugar del primero y con la ficha más completa', () => {
      const vaso = { nombre: 'vaso', plural: 'vasos', gramos: 200, estimada: false };
      const r = armarResultados(
        [],
        {
          alimentos: [
            coca('1', 'Coca Cola', 'Coca-Cola'),
            coca('2', 'Sprite', 'Coca-Cola'),
            coca('3', 'COCA COLA', 'coca', { porciones: [vaso] }),
          ],
          sinDatos: [],
        },
        { alimentos: [coca('4', 'coca-cola', null, { imagen: 'https://x/y.jpg' })], sinDatos: [] },
      );
      expect(claves(r.principales)).toEqual(['off:3', 'off:2']);
    });

    test('lo local nunca se reemplaza, y lo que ya está con datos no se repite sin datos', () => {
      const local = coca('9', 'Coca Cola', 'Coca-Cola', { id: 'casera:x', codigo: null });
      const sinDatosCoca = { codigo: '5', nombre: 'COCA-COLA', marca: 'Coca Cola', imagen: null };
      const r = armarResultados([local], { alimentos: [coca('1', 'coca cola', null, { porciones: [] })], sinDatos: [sinDatosCoca] }, BUSQUEDA_VACIA);
      expect(claves(r.principales)).toEqual(['casera:x']);
      expect(r.mas).toEqual([]);
    });

    test('los sin datos repetidos, uno solo; sin nombre, por código', () => {
      const r = armarResultados(
        [],
        {
          alimentos: [],
          sinDatos: [
            { codigo: '1', nombre: 'Coca cola', marca: null, imagen: null },
            { codigo: '2', nombre: 'COCA COLA', marca: null, imagen: null },
            { codigo: '3', nombre: '', marca: null, imagen: null },
            { codigo: '4', nombre: '', marca: null, imagen: null },
          ],
        },
        BUSQUEDA_VACIA,
      );
      expect(claves(r.mas)).toEqual(['sin-datos:1', 'sin-datos:3', 'sin-datos:4']);
    });
  });
});

describe('productos guardados', () => {
  const [a, b] = leerRespuestaBusqueda(busquedaAlfajor).alimentos;

  test('el último usado va primero, sin repetir', () => {
    expect(recordarProducto([a, b], b).map((x) => x.id)).toEqual([b.id, a.id]);
  });

  test('buscar por código y por texto sin internet', () => {
    expect(buscarPorCodigo([a, b], '77958341')).toBe(b);
    expect(buscarPorCodigo([a, b], '1')).toBeNull();
    expect(buscarGuardados([a, b], 'alfajor vimar')).toEqual([b]);
    expect(buscarGuardados([a, b], '')).toEqual([]);
  });

  test('leer lo guardado descarta lo inválido y las caseras', () => {
    const [casera] = ALIMENTOS_CASEROS;
    expect(leerProductosGuardados([a, { ...b, kcal: null }, casera])).toEqual([a] as Alimento[]);
    expect(leerProductosGuardados('x')).toEqual([]);
  });
});

describe('límites de Open Food Facts', () => {
  test('respuestas de corte', () => {
    expect(esRespuestaLimite(429, '')).toBe(true);
    expect(esRespuestaLimite(503, '')).toBe(true);
    expect(esRespuestaLimite(200, '\n<html><h1>Too many requests</h1>')).toBe(true);
    expect(esRespuestaLimite(200, '{"status":1}')).toBe(false);
    expect(esRespuestaLimite(404, '{"status":0}')).toBe(false);
  });

  test('error de límite', () => {
    expect(esErrorLimite(errorLimite())).toBe(true);
    expect(esErrorLimite(new Error('Network request failed'))).toBe(false);
    expect(esErrorLimite('ErrorLimiteOff')).toBe(false);
  });

  test('caché: vence y se renueva', () => {
    let cache: CacheOff<string> = new Map();
    cache = guardarCache(cache, 'a', 'uno', 1000);
    expect(leerCache(cache, 'a', 999)).toBe('uno');
    expect(leerCache(cache, 'a', 1000)).toBeUndefined();
    expect(leerCache(cache, 'b', 0)).toBeUndefined();
    cache = guardarCache(cache, 'a', 'dos', 2000);
    expect(leerCache(cache, 'a', 1500)).toBe('dos');
  });

  test('caché: a lo sumo el máximo, se van las más viejas', () => {
    let cache: CacheOff<number> = new Map();
    for (let i = 0; i <= MAXIMO_CACHE; i++) cache = guardarCache(cache, `c${i}`, i, 10);
    expect(cache.size).toBe(MAXIMO_CACHE);
    expect(leerCache(cache, 'c0', 0)).toBeUndefined();
    expect(leerCache(cache, `c${MAXIMO_CACHE}`, 0)).toBe(MAXIMO_CACHE);
  });

  test('lo que no se encontró dura menos', () => {
    expect(duracionCacheCodigo({ tipo: 'no-encontrado' })).toBeLessThan(
      duracionCacheCodigo(leerRespuestaProducto(productoOk)),
    );
  });
});
