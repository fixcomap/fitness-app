import filasJson from '../../data/offArgentina.json';
import type { Alimento } from './alimentos';
import { ALIMENTOS_COMUNES } from './comunes';
import {
  alimentoDeFila,
  buscarCodigoOffArgentina,
  buscarCodigoSinConexion,
  buscarEnOffArgentina,
  type FilaOff,
  vinoDeOpenFoodFacts,
} from './offArgentina';
import { armarResultados, BUSQUEDA_VACIA, codigoValido } from './openFoodFacts';
import { pareceCargadoPorPorcion, revisarGenerico } from './plausibilidad';
import { gramosDe } from './porciones';

const OREO = ALIMENTOS_COMUNES.find((a) => a.nombre === 'Oreo')!;

const FILAS: FilaOff[] = [
  ['7790000000011', 'Galletitas de Avena', 'Granja Sur', 450, 8, 65, 17, null, '1 paquete (30 g)', 30, 0],
  ['7790000000028', 'Jugo de Naranja', 'Sol', 45, 0.5, 10, 0, null, '200 ml', 200, { quantity: '1 l' }],
  ['7790000000035', 'Leche Entera Larga Vida', 'Tambo', 60, 3, 4.8, 3.2, null, '', null, { categories_tags: ['en:milks'] }],
  ['7790000000042', 'Galletitas Avena y Pasas', 'Otra', 430, 7, 68, 14, null, '', null, 0],
  ['7790000000059', 'Ябълков сок', 'X', 45, 0, 11, 0, null, '', null, 0], // otro alfabeto
  // Una Oreo con los datos sin revisar: el común (curado) gana.
  [OREO.codigo!, 'Oreo', 'Oreo', 480, 5, 66, 21, null, '', null, 0],
];

describe('una fila de la base de Open Food Facts de Argentina', () => {
  test('es la misma ficha que daría Open Food Facts en vivo (mismo id), con su fuente', () => {
    const a = alimentoDeFila(FILAS[0])!;
    expect(a).toMatchObject({
      id: 'off:7790000000011',
      codigo: '7790000000011',
      origen: 'envasado',
      nombre: 'Galletitas de Avena',
      marca: 'Granja Sur',
      kcal: 450,
      proteinas: 8,
      carbos: 65,
      grasas: 17,
      imagen: null,
      fuente: 'Open Food Facts (licencia ODbL), base de Argentina sin revisar: producto 7790000000011',
    });
    expect(a.porciones).toEqual([{ nombre: 'paquete', plural: 'paquetes', gramos: 30, estimada: false }]);
    expect(a.liquido).toBeUndefined();
  });

  test('las bebidas van en ml, por el envase o por la categoría', () => {
    expect(alimentoDeFila(FILAS[1])).toMatchObject({ liquido: true, densidad: 1 });
    expect(alimentoDeFila(FILAS[2])).toMatchObject({ liquido: true, densidad: 1 });
    expect(gramosDe(alimentoDeFila(FILAS[1])!, { modo: 'ml', ml: 200, litros: false })).toBe(200);
  });

  test('los nombres en otro alfabeto no se usan', () => {
    expect(alimentoDeFila(FILAS[4])).toBeNull();
  });
});

describe('el código de barras sin conexión', () => {
  const propio = { ...alimentoDeFila(FILAS[0])!, id: 'propio:1', origen: 'propio' as const, fuente: 'propio' };
  const usado = { ...alimentoDeFila(FILAS[3])!, nombre: 'Usado antes' };

  test('lo encuentra en la base', () => {
    expect(buscarCodigoSinConexion('7790000000028', [], [], FILAS)?.nombre).toBe('Jugo de Naranja');
    expect(buscarCodigoSinConexion(' 7790000000028 ', [], [], FILAS)?.nombre).toBe('Jugo de Naranja');
    expect(buscarCodigoSinConexion('7790000009999', [], [], FILAS)).toBeNull();
  });

  test('gana lo que el usuario cargó o corrigió a mano, también sobre los comunes y la base', () => {
    expect(buscarCodigoSinConexion('7790000000011', [propio], [], FILAS)).toBe(propio);
    // Corrigió la Oreo con la etiqueta (la creó con su código): gana sobre el común verificado.
    const oreoPropia = { ...OREO, id: 'propio:oreo', origen: 'propio' as const, kcal: 470, fuente: 'propio' };
    expect(buscarCodigoSinConexion(OREO.codigo!, [oreoPropia], [], FILAS)).toBe(oreoPropia);
    // Entre lo ya usado, uno que no vino tal cual de Open Food Facts también gana.
    const oreoAMano = { ...oreoPropia, id: 'propio:oreo-vieja' };
    expect(buscarCodigoSinConexion(OREO.codigo!, [], [oreoAMano], FILAS)).toBe(oreoAMano);
  });

  test('los comunes ganan sólo sobre lo que vino de Open Food Facts: lo ya usado y la base', () => {
    const oreoDeOff = { ...OREO, id: `off:${OREO.codigo}`, kcal: 480, fuente: 'Open Food Facts' };
    expect(vinoDeOpenFoodFacts(oreoDeOff)).toBe(true);
    expect(buscarCodigoSinConexion(OREO.codigo!, [], [oreoDeOff], FILAS)).toBe(OREO);
    expect(buscarCodigoSinConexion(OREO.codigo!, [], [], FILAS)).toBe(OREO);
    expect(buscarCodigoOffArgentina(OREO.codigo!, FILAS)).toBeNull(); // de la base no se usa
  });

  test('sin común, lo ya usado gana sobre la base', () => {
    expect(buscarCodigoSinConexion('7790000000042', [], [usado], FILAS)).toBe(usado);
    expect(buscarCodigoSinConexion('7790000000042', [], [], FILAS)?.nombre).toBe('Galletitas Avena y Pasas');
  });
});

describe('la base en el buscador', () => {
  test('busca por nombre y marca, lo más parecido arriba', () => {
    expect(buscarEnOffArgentina('galletitas avena', 20, FILAS).map((a) => a.nombre)).toEqual([
      'Galletitas Avena y Pasas',
      'Galletitas de Avena',
    ]);
    expect(buscarEnOffArgentina('granja', 20, FILAS).map((a) => a.nombre)).toEqual(['Galletitas de Avena']);
    expect(buscarEnOffArgentina('oreo', 20, FILAS)).toEqual([]); // es un común: está en los locales
    expect(buscarEnOffArgentina('  ', 20, FILAS)).toEqual([]);
    expect(buscarEnOffArgentina('galletitas', 1, FILAS)).toHaveLength(1);
  });

  test('va al final, sin reemplazar ni repetir lo que ya está (por código o por nombre y marca)', () => {
    const base = buscarEnOffArgentina('galletitas', 20, FILAS);
    // El mismo producto que el primero de la base, pero de la búsqueda en vivo (con foto).
    const deInternet: Alimento = { ...base[0], id: `${base[0].id}-vivo`, imagen: 'foto.jpg' };
    const r = armarResultados(
      [OREO],
      { alimentos: [deInternet], sinDatos: [] },
      BUSQUEDA_VACIA,
      [],
      [...base, alimentoDeFila(FILAS[5]) ?? OREO],
    );
    const ids = r.principales.map((i) => (i.tipo === 'alimento' ? i.alimento.id : ''));
    // Oreo (local), el de internet y, al final, lo de la base que no estaba.
    expect(ids[0]).toBe(OREO.id);
    expect(ids[1]).toBe(`${base[0].id}-vivo`);
    expect(ids.slice(2)).toEqual(base.slice(1).map((a) => a.id));
    expect(ids).toHaveLength(2 + base.length - 1);
    expect(r.locales).toBe(1);
  });

  test('sin conexión, la base queda debajo de los locales', () => {
    const base = buscarEnOffArgentina('jugo', 20, FILAS);
    const r = armarResultados([OREO], BUSQUEDA_VACIA, BUSQUEDA_VACIA, [], base);
    expect(r.principales.map((i) => (i.tipo === 'alimento' ? i.alimento.nombre : ''))).toEqual(['Oreo', 'Jugo de Naranja']);
  });
});

describe('el archivo src/data/offArgentina.json', () => {
  const filas = filasJson as unknown as FilaOff[];
  test('filas válidas, sin códigos repetidos ni de los comunes, que pasan la revisión sin categoría', () => {
    expect(filas.length).toBeGreaterThan(0);
    expect(new Set(filas.map((f) => f[0])).size).toBe(filas.length);
    const comunes = new Set(ALIMENTOS_COMUNES.map((a) => a.codigo));
    for (const f of filas) {
      const [codigo, nombre, , kcal, proteinas, carbos, grasas, alcohol] = f;
      expect([codigo, codigoValido(codigo), comunes.has(codigo)]).toEqual([codigo, true, false]);
      expect(nombre.trim()).not.toBe('');
      const revision = revisarGenerico({ kcal, proteinas, carbos, grasas, alcohol: alcohol ?? undefined });
      expect([codigo, revision.ok]).toEqual([codigo, true]);
      expect(pareceCargadoPorPorcion({ serving_quantity: f[9] })).toBe(false);
    }
  });
});
