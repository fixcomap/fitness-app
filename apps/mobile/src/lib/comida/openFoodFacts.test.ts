// Con respuestas reales de Open Food Facts guardadas en __fixtures__ (sin internet).
import busquedaAlfajor from './__fixtures__/off-busqueda-alfajor.json';
import productoBonobon from './__fixtures__/off-producto-bonobon.json';
import productoNoExiste from './__fixtures__/off-producto-no-existe.json';
import productoOk from './__fixtures__/off-producto-ok.json';
import { ALIMENTOS_CASEROS, subtituloAlimento, type Alimento } from './alimentos';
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
  categoriaOff,
  identidadProducto,
  mismoProducto,
  conLiquidoDetectado,
  esBebidaPorNombre,
  esCodigoArgentino,
  esNombreLatino,
  kcalCorregidas,
  limpiarNombreOff,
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
  USER_AGENT_OFF,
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
    expect(campos).toEqual(
      expect.arrayContaining([
        'quantity',
        'product_quantity_unit',
        'serving_quantity_unit',
        'nutrition_data_per',
        'nutrition_data_prepared_per',
        'categories_tags',
        'countries_tags',
      ]),
    );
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

  test('líquido también si los valores son cada 100 ml, aunque no diga la unidad del envase', () => {
    expect(esLiquidoOff({ nutrition_data_per: '100ml' })).toBe(true);
    expect(esLiquidoOff({ nutrition_data_per: '100g', nutrition_data_prepared_per: '100ml' })).toBe(true);
    expect(esLiquidoOff({ nutrition_data_per: '100g', nutrition_data_prepared_per: '100g' })).toBe(false);
    expect(esLiquidoOff({ nutrition_data_per: 'serving' })).toBe(false);
  });

  test('líquido también por categoría de bebidas, salvo en polvo o concentrado', () => {
    for (const tags of [
      ['en:beverages-and-beverages-preparations', 'en:beverages', 'en:sodas', 'en:colas'],
      ['en:waters', 'en:flavored-waters'],
      ['en:juices'],
      ['en:beers'],
      ['en:dairies', 'en:milks'],
      ['en:plant-based-milks'],
    ]) {
      expect([tags, esLiquidoOff({ categories_tags: tags })]).toEqual([tags, true]);
    }
    for (const tags of [
      ['en:dairies', 'en:milks', 'en:milk-powders'],
      ['en:beverages', 'en:instant-beverages'],
      ['en:beverages', 'en:fruit-juice-concentrates'],
      ['en:snacks', 'en:biscuits'],
      ['en:beverages-and-beverages-preparations'], // sólo el padre: puede ser un polvo
    ]) {
      expect([tags, esLiquidoOff({ categories_tags: tags })]).toEqual([tags, false]);
    }
  });

  test('una Levité sin unidad de volumen pero con valores cada 100 ml: líquida, en ml y "kcal / 100 ml"', () => {
    const levite = {
      code: '7798062548679',
      product_name: 'Levite Pomelo',
      brands: 'Levité',
      nutrition_data_per: '100ml',
      categories_tags: ['en:beverages', 'en:waters', 'en:flavored-waters'],
      nutriments: { 'energy-kcal_100g': 35.5, proteins_100g: 0, carbohydrates_100g: 8.5, fat_100g: 0 },
    };
    const a = alimentoDesdeOff(levite)!;
    expect(a).toMatchObject({ densidad: 1, liquido: true });
    expect(cantidadInicial(a)).toEqual({ modo: 'ml', ml: 200, litros: false });
    expect(subtituloAlimento(a)).toBe('Levité · 36 kcal / 100 ml');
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
  test('los productos con kcal y, aparte, los que no las tienen y los de datos dudosos', () => {
    // De los 6 resultados, 2 vienen sin kcal (Milka Oreo y Bon o Bon) y 1 con kcal que no cierran con los
    // macros (un alfajor de 207 kcal: los macros dan 176).
    const r = leerRespuestaBusqueda(busquedaAlfajor);
    expect(r.alimentos.map((a) => a.codigo)).toEqual(['77965134', '77958341', '7798196060047']);
    expect(r.dudosos?.map((a) => a.codigo)).toEqual(['77957023']);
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

    const mismo = (a: [string, string | null], b: [string, string | null]) =>
      mismoProducto(identidadProducto(...a), identidadProducto(...b));

    test('el mismo sin importar mayúsculas, signos, orden ni palabras repetidas', () => {
      expect(mismo(['Coca cola', 'Coca-Cola'], ['COCA COLA', 'coca'])).toBe(true);
      expect(mismo(['Coca cola', 'Coca-Cola'], ['Coca-Cola Zero', 'Coca-Cola'])).toBe(false);
    });

    test('misma marca y mismo sabor aunque el nombre cambie un poco', () => {
      expect(mismo(['Levité Pomelo', 'Villa del Sur'], ['Levite sabor a Pomelo', 'Villa del sur'])).toBe(true);
      // la marca de uno en el nombre del otro
      expect(mismo(['Levite Pomelo', 'Levite'], ['Levite sabor a Pomelo', 'Villa del sur'])).toBe(true);
      // el tamaño del envase no cuenta
      expect(mismo(['Levité Manzana 1.5L', 'Villa Del Sur'], ['Levite Manzana 2,25 lts', 'Villa del Sur'])).toBe(true);
      expect(mismo(['Leche 3% 1 l', 'La Serenísima'], ['Leche 1%', 'La Serenísima'])).toBe(false);
    });

    test('otro sabor u otra marca: distintos; sin marca, sólo si tiene las mismas palabras', () => {
      expect(mismo(['Levite Pomelo', 'Villa del Sur'], ['Levite cero Pomelo', 'Villa del Sur'])).toBe(false);
      expect(mismo(['Levite Pomelo', 'Villa del Sur'], ['Levite Naranja', 'Villa del Sur'])).toBe(false);
      expect(mismo(['Levité Fresa', 'Bonafont'], ['Levite Fresa', 'Villa del Sur'])).toBe(false);
      expect(mismo(['Levite', 'Benecol'], ['Chavre Levite', 'Mo'])).toBe(false);
      expect(mismo(['Leche entera', null], ['Leche entera', 'La Serenísima'])).toBe(false);
      expect(mismo(['Leche entera', null], ['Leche Entera', null])).toBe(true);
      expect(mismo(['coca-cola', null], ['Coca Cola', 'Coca-Cola'])).toBe(true);
    });

    test('"Levité Pomelo" y "Levite sabor a Pomelo": uno solo en los resultados', () => {
      const pomelo = coca;
      const comun = pomelo('7798062548679', 'Levité Pomelo', 'Villa del Sur');
      const r = armarResultados(
        [comun],
        {
          alimentos: [pomelo('7799155000982', 'Levite sabor a Pomelo', 'Villa del sur')],
          sinDatos: [{ codigo: '2722062548679', nombre: 'Levite pomelo 1.5L', marca: null, imagen: null }],
        },
        BUSQUEDA_VACIA,
      );
      expect(claves(r.principales)).toEqual([comun.id]);
      // el sin datos no tiene marca: queda en "Ver más"
      expect(r.mas).toHaveLength(1);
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

describe('filtro de Open Food Facts en vivo', () => {
  const producto = (nombre: string, nutriments: Record<string, number>, extra: Record<string, unknown> = {}) => ({
    code: '7790895000000',
    product_name: nombre,
    brands: 'Marca',
    nutriments,
    ...extra,
  });
  const leer = (...hits: unknown[]) => leerRespuestaBusqueda({ hits });
  const coca = { 'energy-kcal_100g': 42, carbohydrates_100g: 10.6, proteins_100g: 0, fat_100g: 0 };

  test('kJ cargados como kcal: se pasan a kcal (180 → 43)', () => {
    expect(kcalCorregidas(180, { proteinas: 0, carbos: 10.6, grasas: 0 })).toBeCloseTo(43, 0);
    expect(kcalCorregidas(42, { proteinas: 0, carbos: 10.6, grasas: 0 })).toBe(42);
    // si tampoco cierran en kcal, o casi no tiene, quedan como estaban
    expect(kcalCorregidas(500, { proteinas: 0, carbos: 10.6, grasas: 0 })).toBe(500);
    expect(kcalCorregidas(20, { proteinas: 0, carbos: 0, grasas: 0 })).toBe(20);
    const [a] = leer(producto('Coca Cola', { ...coca, 'energy-kcal_100g': 180 })).alimentos;
    expect(a.kcal).toBe(43);
  });

  test('valores que no cierran: datos dudosos', () => {
    const r = leer(producto('Coca Cola', { ...coca, 'energy-kcal_100g': 139 }));
    expect(r.alimentos).toEqual([]);
    expect(r.dudosos?.map((a) => a.nombre)).toEqual(['Coca Cola']);
  });

  test('absurdos para su categoría (por las de Open Food Facts): datos dudosos', () => {
    const sodas = { categories_tags: ['en:beverages', 'en:sodas', 'en:colas'] };
    // 139 kcal con 34,8 g de azúcar cierra, pero no es una gaseosa común
    const cara = producto('Coca Cola', { ...coca, 'energy-kcal_100g': 139, carbohydrates_100g: 34.8 }, sodas);
    expect(leer(cara).dudosos).toHaveLength(1);
    expect(leer(producto('Coca Cola', coca, sodas)).alimentos).toHaveLength(1);
    // una zero con 42 kcal
    expect(leer(producto('Coca Cola Zero', coca, sodas)).dudosos).toHaveLength(1);
    // sin categoría reconocida, sólo se mira que cierren
    expect(leer(producto('Algo', { ...coca, 'energy-kcal_100g': 139, carbohydrates_100g: 34.8 })).alimentos).toHaveLength(1);
  });

  test('categoría por las de Open Food Facts: gaseosas (zero por el nombre) y cervezas (no las sin alcohol)', () => {
    expect(categoriaOff(['en:sodas'], 'Sprite')).toBe('gaseosa');
    expect(categoriaOff(['en:colas'], 'Coca-Cola Sin Azúcar')).toBe('gaseosa-zero');
    expect(categoriaOff(['en:beers'], 'Quilmes Clásica')).toBe('cerveza');
    expect(categoriaOff(['en:beers', 'en:non-alcoholic-beers'], 'Quilmes 0.0')).toBeUndefined();
    expect(categoriaOff(['en:beers'], 'Heineken 0,0')).toBeUndefined();
    expect(categoriaOff(['en:yogurts'], 'Yogur')).toBeUndefined();
    expect(categoriaOff(undefined, 'Algo')).toBeUndefined();
  });

  test('nombres en otro alfabeto, afuera (con datos o sin)', () => {
    expect(esNombreLatino('Coca-Cola Zero 2,25 L')).toBe(true);
    expect(esNombreLatino('Ñoquis de papá')).toBe(true);
    expect(esNombreLatino('โค้ก')).toBe(false);
    expect(esNombreLatino('可口可乐 Coca')).toBe(false);
    expect(esNombreLatino('Кока-Кола')).toBe(false);
    expect(esNombreLatino('Coca Cola 🥤')).toBe(true);
    const r = leer(producto('โค้ก ออริจินัล', coca), { code: '7790895000001', product_name: 'Кока-Кола' });
    expect(r).toEqual({ alimentos: [], sinDatos: [], dudosos: [], deArgentina: [] });
  });

  test('los dudosos van detrás de "Ver más", marcados, antes de los sin datos y sin repetir lo de arriba', () => {
    const [bien] = leer(producto('Coca Cola', coca)).alimentos;
    const [dudoso] = leer({ ...producto('Fanta', { ...coca, 'energy-kcal_100g': 139 }), code: '7790895000002' }).dudosos ?? [];
    const repetido = { ...dudoso, id: 'off:3', codigo: '3', nombre: 'COCA COLA' };
    const sinDatos = { codigo: '4', nombre: 'Sprite', marca: null, imagen: null };
    const r = armarResultados([], { alimentos: [bien], sinDatos: [sinDatos], dudosos: [dudoso, repetido] }, BUSQUEDA_VACIA);
    expect(r.principales.map(claveItem)).toEqual([bien.id]);
    expect(r.mas).toEqual([
      { tipo: 'alimento', alimento: dudoso, dudoso: true },
      { tipo: 'sin-datos', producto: sinDatos },
    ]);
    expect(textoVerMas(r.mas)).toBe('Ver más (1 con datos dudosos, 1 sin datos)');
    expect(textoVerMas(r.mas.slice(0, 1))).toBe('Ver más (1 con datos dudosos)');
  });

  test('pide las categorías y se identifica como la app', () => {
    expect(urlBusqueda('coca', true)).toContain('categories_tags');
    expect(USER_AGENT_OFF).toBe('UnaMas/0.1 (elias@fixcomap.com)');
  });
});

describe('nombres con partes repetidas', () => {
  test('se saca cada parte que ya está en una anterior', () => {
    expect(limpiarNombreOff('Coca-Cola Zero - Coca Cola - Coca Cola - Coca Cola')).toBe('Coca-Cola Zero');
    expect(limpiarNombreOff('Alfajor Jorgito - jorgito / ALFAJOR')).toBe('Alfajor Jorgito');
    expect(limpiarNombreOff('Galletitas - Oreo')).toBe('Galletitas - Oreo'); // partes distintas: quedan
  });

  test('sin separadores, o con guiones dentro de una palabra, no cambia', () => {
    expect(limpiarNombreOff('Coca-Cola Zero')).toBe('Coca-Cola Zero');
    expect(limpiarNombreOff('Leche 3% - La Serenísima')).toBe('Leche 3% - La Serenísima');
    expect(limpiarNombreOff('')).toBe('');
  });

  test('al leer la búsqueda, con datos y sin datos', () => {
    const r = leerRespuestaBusqueda({
      hits: [
        {
          code: '7790895068096',
          product_name: 'Coca-Cola Zero - Coca Cola - Coca Cola',
          brands: 'Coca-Cola',
          nutriments: { 'energy-kcal_100g': 0, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 },
        },
        { code: '7790895064210', product_name: 'Sprite Zero - Sprite' },
      ],
    });
    expect(r.alimentos[0].nombre).toBe('Coca-Cola Zero');
    expect(r.sinDatos[0].nombre).toBe('Sprite Zero');
  });
});

describe('Argentina antes que otros países', () => {
  const nutr = { 'energy-kcal_100g': 35, proteins_100g: 0, carbohydrates_100g: 8.5, fat_100g: 0 };
  const hit = (code: string, product_name: string, brands: string, extra: Record<string, unknown> = {}) => ({
    code,
    product_name,
    brands,
    nutriments: nutr,
    ...extra,
  });
  // Lo que trae la búsqueda del mundo con "levite": margarinas de Finlandia, una Levité de México y Levités
  // de acá (una con Argentina en sus países y otra sólo con código argentino).
  const mundo = leerRespuestaBusqueda({
    hits: [
      hit('6410405337832', 'Chavre Levite', 'Mo', { countries_tags: ['en:finland'] }),
      hit('0758104007882', 'Levité Fresa', 'Bonafont', { countries_tags: ['en:mexico'] }),
      hit('7798062548709', 'Levité Manzana', 'Villa del Sur', { countries_tags: ['en:argentina'] }),
      hit('7799155000449', 'Levite Naranja', 'Villa del Sur'),
      { code: '6731804006656', product_name: 'Levite' },
      { code: '7790315000910', product_name: 'Levite cero' },
    ],
  });
  const codigos = (items: ItemResultado[]) =>
    items.map((i) => (i.tipo === 'alimento' ? i.alimento.codigo : i.producto.codigo));

  test('código argentino: 779 y 13 dígitos', () => {
    expect(esCodigoArgentino('7790895000997')).toBe(true);
    expect(esCodigoArgentino('0758104007882')).toBe(false);
    expect(esCodigoArgentino('77957023')).toBe(false);
    expect(esCodigoArgentino(null)).toBe(false);
    expect(mundo.deArgentina).toEqual(['7798062548709']);
  });

  test('aunque falle la búsqueda de Argentina, los de acá que trae la del mundo van primero', () => {
    const r = armarResultados([], BUSQUEDA_VACIA, mundo);
    expect(codigos(r.principales)).toEqual(['7798062548709', '7799155000449', '6410405337832', '0758104007882']);
    expect(codigos(r.mas)).toEqual(['7790315000910', '6731804006656']);
  });

  test('con las dos búsquedas: primero la de Argentina, después los de acá del mundo, después el resto', () => {
    const argentina = leerRespuestaBusqueda({ hits: [hit('7798062548679', 'Levite Pomelo', 'Levite')] });
    const r = armarResultados([], argentina, mundo);
    expect(codigos(r.principales)).toEqual([
      '7798062548679',
      '7798062548709',
      '7799155000449',
      '6410405337832',
      '0758104007882',
    ]);
  });
});

describe('bebidas por el nombre', () => {
  // Como vienen de Open Food Facts (Argentina): sin unidad de volumen, sin categorías y "cada 100 g".
  const bebida = (code: string, product_name: string, brands: string, kcal: number, carbos: number) => ({
    code,
    product_name,
    brands,
    nutrition_data_per: '100g',
    nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 0, carbohydrates_100g: carbos, fat_100g: 0 },
  });
  const coca = bebida('7790895000782', 'Coca', 'Cocacola', 42, 10.6);
  const zero = bebida('7790895067570', 'Coca-Cola Zero', 'Coca-Cola', 0, 0);
  const levite = bebida('7799155000982', 'Levite sabor a Pomelo', 'Villa del sur', 35, 8.5);

  test('gaseosas, aguas, jugos, leches, cervezas, mate o té: bebidas', () => {
    for (const nombre of [
      'Coca',
      'Cocacola',
      'Coca-Cola Zero',
      'Levité Pomelo',
      'Agua mineral',
      'Jugo de naranja',
      'Néctar de durazno',
      'Cerveza rubia',
      'Leche entera',
      'Chocolatada',
      'Yogur bebible frutilla',
      'Bebida isotónica',
      'Energizante',
      'Té verde listo para tomar',
      'Mate cocido listo',
      'Soda',
    ]) {
      expect([nombre, esBebidaPorNombre(nombre)]).toEqual([nombre, true]);
    }
  });

  test('salvo lo que el nombre dice que es sólido', () => {
    for (const nombre of [
      'Dulce de leche',
      'Chocolate con leche',
      'Galletitas de agua',
      'Alfajor de chocolate',
      'Leche en polvo',
      'Helado de dulce de leche',
      'Queso cremoso',
      'Yogur firme frutilla',
      'Yerba mate',
      'Té en saquitos',
      'Colación', // "cola" sólo como palabra entera
      'Pan lactal',
    ]) {
      expect([nombre, esBebidaPorNombre(nombre)]).toEqual([nombre, false]);
    }
  });

  test('Coca de Cocacola, Coca-Cola Zero y Levite: líquidas, densidad 1, "/ 100 ml" y en ml', () => {
    for (const p of [coca, zero, levite]) {
      const a = alimentoDesdeOff(p)!;
      expect([p.product_name, a.liquido, a.densidad]).toEqual([p.product_name, true, 1]);
      expect(subtituloAlimento(a)).toMatch(/kcal \/ 100 ml$/);
      expect(cantidadInicial(a)).toMatchObject({ modo: 'ml' });
    }
    expect(subtituloAlimento(alimentoDesdeOff(coca)!)).toBe('Cocacola · 42 kcal / 100 ml');
  });

  test('los guardados antes del arreglo, sin líquido: al leerlos y al recordarlos, pasan a líquidos', () => {
    const viejos = [coca, zero, levite].map((p) => {
      const { liquido: _l, densidad: _d, ...sinLiquido } = alimentoDesdeOff(p)!;
      return sinLiquido;
    });
    const leidos = leerProductosGuardados(JSON.parse(JSON.stringify(viejos)));
    expect(leidos.map((a) => [a.nombre, a.liquido, a.densidad])).toEqual([
      ['Coca', true, 1],
      ['Coca-Cola Zero', true, 1],
      ['Levite sabor a Pomelo', true, 1],
    ]);
    expect(subtituloAlimento(leidos[0])).toBe('Cocacola · 42 kcal / 100 ml');
    expect(recordarProducto([], viejos[1])[0]).toMatchObject({ liquido: true, densidad: 1 });
    expect(buscarGuardados(leidos, 'coca').every((a) => a.liquido)).toBe(true);
    // lo demás queda igual
    const alfajor = { ...viejos[0], nombre: 'Alfajor triple' };
    expect(conLiquidoDetectado(alfajor)).toBe(alfajor);
  });
});
