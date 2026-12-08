import { crearClienteApi, ErrorApi } from '../api';
import { alimentoDesdeBorrador, BORRADOR_ALIMENTO_VACIO, erroresAlimento, type BorradorAlimento } from './propios';
import {
  avisoValores,
  borradorDesdeTabla,
  errorTabla,
  leerRespuestaTabla,
  SIN_TABLA,
  textoLeido,
  type TablaFoto,
} from './tablaFoto';

// Un alfajor de 50 g, ya pasado a 100 g por la API: 440 kcal, 5 P, 62 C, 19,2 G (cierra: 4·5 + 4·62 + 9·19,2).
const alfajor: TablaFoto = {
  nombre: 'Alfajor de chocolate',
  marca: 'Guaymallén',
  unidad: 'g',
  base: 'porcion',
  porcion: 50,
  kcal: 440,
  proteinas: 5,
  carbos: 62,
  grasas: 19.2,
};

describe('leerRespuestaTabla', () => {
  test('lee la tabla de la respuesta', () => {
    expect(leerRespuestaTabla({ tabla: { ...alfajor, nombre: '  Alfajor de chocolate ' } })).toEqual(alfajor);
  });

  test('null si la IA no encontró una tabla; undefined si la respuesta no tiene forma', () => {
    expect(leerRespuestaTabla({ tabla: null })).toBeNull();
    for (const malo of [null, {}, { tabla: 'x' }, { tabla: { ...alfajor, unidad: 'kg' } }, { tabla: { ...alfajor, kcal: -1 } }]) {
      expect(leerRespuestaTabla(malo)).toBeUndefined();
    }
  });

  test('sin nombre ni porción: vacío y null', () => {
    const r = leerRespuestaTabla({ tabla: { ...alfajor, nombre: 3, marca: undefined, porcion: 0, base: 'cada100' } });
    expect(r).toMatchObject({ nombre: '', marca: '', porcion: null, base: 'cada100' });
  });
});

describe('borradorDesdeTabla', () => {
  test('completa el formulario cada 100 g, con coma decimal, y la porción de la etiqueta', () => {
    const b = borradorDesdeTabla(alfajor, { ...BORRADOR_ALIMENTO_VACIO, base: 'porcion', codigo: '7790040000000' });
    expect(b).toEqual<BorradorAlimento>({
      ...BORRADOR_ALIMENTO_VACIO,
      nombre: 'Alfajor de chocolate',
      marca: 'Guaymallén',
      base: '100g',
      unidadPorcion: 'g',
      porcionGramos: '50',
      kcal: '440',
      proteinas: '5',
      carbos: '62',
      grasas: '19,2',
      codigo: '7790040000000',
    });
    // Y queda guardable tal cual, con el código de barras y la porción de 50 g.
    expect(erroresAlimento(b)).toEqual({});
    const alimento = alimentoDesdeBorrador(b, 'x');
    expect(alimento).toMatchObject({ kcal: 440, grasas: 19.2, codigo: '7790040000000', origen: 'propio' });
    expect(alimento?.porciones).toEqual([{ nombre: 'porción', plural: 'porciones', gramos: 50, estimada: false }]);
  });

  test('respeta el nombre y la marca que ya estaban (lo buscado o lo de Open Food Facts)', () => {
    const b = borradorDesdeTabla(alfajor, { ...BORRADOR_ALIMENTO_VACIO, nombre: 'Alfajor triple', marca: 'Fantoche' });
    expect([b.nombre, b.marca]).toEqual(['Alfajor triple', 'Fantoche']);
  });

  test('una bebida queda en ml; sin porción en la etiqueta, la que estaba', () => {
    const leche: TablaFoto = { ...alfajor, unidad: 'ml', base: 'cada100', porcion: null, kcal: 35, grasas: 0 };
    const b = borradorDesdeTabla(leche, { ...BORRADOR_ALIMENTO_VACIO, porcionGramos: '200' });
    expect(b).toMatchObject({ unidadPorcion: 'ml', porcionGramos: '200', base: '100g', grasas: '0' });
    expect(alimentoDesdeBorrador(b, 'x')).toMatchObject({ liquido: true, densidad: 1 });
  });
});

test('textoLeido: dice si la etiqueta era por porción y se pasó a 100', () => {
  expect(textoLeido(alfajor)).toMatch(/^La etiqueta era por porción de 50 g: la pasamos a cada 100 g\./);
  expect(textoLeido({ ...alfajor, base: 'cada100', unidad: 'ml' })).toMatch(/^Copiamos los valores cada 100 ml\./);
});

describe('avisoValores: 4-4-9 (±15 %) y rangos', () => {
  test('si cierran, no hay aviso', () => {
    expect(avisoValores(alfajor)).toBeNull();
    // Dentro del 15 %: 440 por los macros, 500 declaradas.
    expect(avisoValores({ ...alfajor, kcal: 500 })).toBeNull();
  });

  test('si las kcal no cierran con los macros, dice cuántas serían', () => {
    const aviso = avisoValores({ ...alfajor, kcal: 220 }); // la de la porción, sin convertir
    expect(aviso).toMatch(/no cierran/);
    expect(aviso).toMatch(/unas 441 kcal, no 220/);
  });

  test('macros que suman más de 100 g o más de 900 kcal', () => {
    expect(avisoValores({ kcal: 500, proteinas: 50, carbos: 50, grasas: 10 })).toMatch(/suman más de 100 g/);
    expect(avisoValores({ kcal: 950, proteinas: 0, carbos: 0, grasas: 100 })).toMatch(/Más de 900 kcal/);
  });
});

test('errorTabla: los mensajes como en la foto del plato', () => {
  const limite = 'Llegaste al límite de 10 fotos por hoy. Mañana tenés 10 fotos de nuevo.';
  expect(errorTabla(new ErrorApi('limite', limite, 429))).toBe(limite);
  expect(errorTabla(new ErrorApi('pedido', 'x', 422))).toBe(SIN_TABLA);
  expect(errorTabla(new ErrorApi('pedido', 'x', 413))).toMatch(/Probá con otra/);
  expect(errorTabla(new ErrorApi('red', 'x'))).toMatch(/conexión/);
  expect(errorTabla(new Error('x'))).toMatch(/Probá de nuevo/);
});

describe('cliente: POST /comida/tabla', () => {
  const cliente = (respuesta: unknown, status = 200) => {
    const pedidos: { url: string; init: RequestInit }[] = [];
    const api = crearClienteApi({
      url: 'https://api.test',
      dispositivo: async () => 'dispositivo',
      fetch: (async (url: string, init: RequestInit) => {
        pedidos.push({ url, init });
        return new Response(JSON.stringify(respuesta), { status });
      }) as typeof fetch,
    });
    return { api, pedidos };
  };
  const foto = new Blob(['jpeg'], { type: 'image/jpeg' });

  test('manda la foto en JPEG y devuelve la tabla', async () => {
    const { api, pedidos } = cliente({ tabla: alfajor });
    await expect(api.tablaNutricional(foto)).resolves.toEqual(alfajor);
    expect(pedidos[0].url).toBe('https://api.test/comida/tabla');
    expect(pedidos[0].init.method).toBe('POST');
    expect((pedidos[0].init.headers as Record<string, string>)['Content-Type']).toBe('image/jpeg');
    expect(pedidos[0].init.body).toBe(foto);
  });

  test('null si no la pudo leer; error si la respuesta no tiene forma', async () => {
    await expect(cliente({ tabla: null }).api.tablaNutricional(foto)).resolves.toBeNull();
    await expect(cliente({ items: [] }).api.tablaNutricional(foto)).rejects.toMatchObject({ tipo: 'respuesta' });
  });
});
