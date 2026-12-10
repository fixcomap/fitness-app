import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import {
  alternarExtra,
  cambiarExtra,
  cantidadAlCambiarMedida,
  cantidadesDe,
  caseraDe,
  chipDe,
  chipsDetectados,
  eleccionDe,
  itemExtra,
  medidasDe,
  quitarExtras,
  SALSAS,
  tieneExtra,
  type OpcionExtra,
} from './extrasFoto';
import { resolverItemsFoto, type ItemResultado } from './fotoIa';
import { gramosDe, nutrientesCantidad } from './porciones';

const vacia = { recientes: [], propios: [] };

// Un ítem que encontró la IA.
const deIa = (nombre: string): ItemResultado => ({
  alimento: { ...ALIMENTOS_CASEROS[0], id: `estimado:${nombre}`, nombre, origen: 'estimado' },
  cantidad: { modo: 'gramos', gramos: 150 },
  donde: 'estimado',
  confianza: 0.9,
});

test('cada opción es una comida casera con cucharada y cucharadita', () => {
  const opciones: OpcionExtra[] = ['aceite', 'manteca', 'mayonesa', ...SALSAS];
  for (const o of opciones) {
    const nombres = caseraDe(o).porciones.map((p) => p.nombre);
    expect(nombres).toEqual(expect.arrayContaining(['cucharada', 'cucharadita']));
  }
  expect(SALSAS.map((s) => caseraDe(s).nombre)).toEqual(['Salsa de tomate', 'Salsa blanca', 'Salsa golf']);
  expect(chipDe('salsa-golf')).toBe('salsa');
  expect(chipDe('aceite')).toBe('aceite');
});

describe('itemExtra', () => {
  test('la casera, en cucharadas, marcada como agregada', () => {
    const item = itemExtra('mayonesa', 'cucharada', 2, vacia);
    expect(item.alimento).toBe(caseraDe('mayonesa'));
    expect(item.donde).toBe('casera');
    expect(item.extra).toBe('mayonesa');
    expect(eleccionDe(item)).toEqual({ medida: 'cucharada', cantidad: 2 });
    // 2 cucharadas de 14 g a 680 kcal / 100 g
    expect(nutrientesCantidad(item.alimento, item.cantidad).kcal).toBe(190);
  });

  test('con buscarAlimentoDeItem: si hay un reciente con ese nombre, usa ése', () => {
    const reciente: Alimento = { ...caseraDe('aceite'), id: 'propio:aceite', origen: 'propio' };
    const item = itemExtra('aceite', 'cucharadita', 1, { recientes: [reciente], propios: [] });
    expect(item.alimento).toBe(reciente);
    expect(item.donde).toBe('reciente');
  });

  test('si el alimento encontrado no tiene esa porción, usa la genérica (cucharada de 15 ml con su densidad)', () => {
    const sinPorciones: Alimento = { ...caseraDe('manteca'), id: 'propio:manteca', porciones: [] };
    const item = itemExtra('manteca', 'cucharada', 3, { recientes: [sinPorciones], propios: [] });
    expect(item.cantidad).toEqual({ modo: 'unidades', unidades: 3, porcion: 1 }); // cucharadita, cucharada…
    expect(gramosDe(item.alimento, item.cantidad)).toBeCloseTo(41, 0); // 3 × 13,65 g
    expect(eleccionDe(item)).toEqual({ medida: 'cucharada', cantidad: 3 });
  });

  test('si faltara la casera en la base, avisa (es un error de la app)', () => {
    expect(() => itemExtra('aceite', 'cucharada', 1, { recientes: [], propios: [], caseras: [] })).toThrow();
  });
});

describe('aceite en ml', () => {
  test('sólo el aceite tiene ml: 5, 10, 15 o 30', () => {
    expect(medidasDe('aceite')).toEqual(['cucharadita', 'cucharada', 'ml']);
    expect(medidasDe('mayonesa')).toEqual(['cucharadita', 'cucharada']);
    expect(cantidadesDe('ml')).toEqual([5, 10, 15, 30]);
    expect(cantidadesDe('cucharada')).toEqual([1, 2, 3]);
  });

  test('en gramos con densidad 0,92: 5 ml son 4,6 g', () => {
    const gramos = [5, 10, 15, 30].map((ml) => itemExtra('aceite', 'ml', ml, vacia).cantidad);
    expect(gramos).toEqual([4.6, 9.2, 13.8, 27.6].map((g) => ({ modo: 'gramos', gramos: g })));
    const item = itemExtra('aceite', 'ml', 15, vacia);
    expect(item.donde).toBe('casera');
    expect(eleccionDe(item)).toEqual({ medida: 'ml', cantidad: 15 });
    // 13,8 g a 884 kcal / 100 g
    expect(nutrientesCantidad(item.alimento, item.cantidad).kcal).toBe(122);
  });

  test('otros gramos (cambiados a mano) no son una elección de ml', () => {
    const item = itemExtra('aceite', 'ml', 10, vacia);
    expect(eleccionDe({ ...item, cantidad: { modo: 'gramos', gramos: 20 } })).toBeNull();
  });

  test('al cambiar de medida, la cantidad sigue si sirve; si no, la inicial', () => {
    expect(cantidadAlCambiarMedida('cucharada', 2)).toBe(2);
    expect(cantidadAlCambiarMedida('ml', 2)).toBe(15);
    expect(cantidadAlCambiarMedida('cucharadita', 30)).toBe(1);
    expect(cantidadAlCambiarMedida('ml', undefined)).toBe(15);
  });
});

describe('elegir en la tarjeta', () => {
  const ia = [deIa('Milanesa de carne'), deIa('Ensalada')];

  test('prender suma una cucharada al final; apagar la saca', () => {
    const con = alternarExtra(ia, 'aceite', vacia);
    expect(con).toHaveLength(3);
    expect(con.slice(0, 2)).toEqual(ia);
    expect(eleccionDe(con[2])).toEqual({ medida: 'cucharada', cantidad: 1 });
    expect(tieneExtra(con, 'aceite')).toBe(true);
    expect(alternarExtra(con, 'aceite', vacia)).toEqual(ia);
  });

  test('se puede elegir más de uno, y cambiar medida y cantidad en su lugar', () => {
    let items = alternarExtra(alternarExtra(ia, 'aceite', vacia), 'salsa-tomate', vacia);
    items = cambiarExtra(items, 'aceite', 'cucharadita', 3, vacia);
    expect(items.map((i) => i.extra)).toEqual([undefined, undefined, 'aceite', 'salsa-tomate']);
    expect(eleccionDe(items[2])).toEqual({ medida: 'cucharadita', cantidad: 3 });
    expect(eleccionDe(items[3])).toEqual({ medida: 'cucharada', cantidad: 1 });
  });

  test('si se edita a mano a otra cantidad, la tarjeta no marca ninguna', () => {
    const [item] = alternarExtra([], 'manteca', vacia);
    expect(eleccionDe({ ...item, cantidad: { ...item.cantidad, unidades: 1.5 } as typeof item.cantidad })).toBeNull();
    expect(eleccionDe({ ...item, cantidad: { modo: 'gramos', gramos: 20 } })).toBeNull();
  });

  test('"Nada" saca lo elegido y deja lo de la IA; también sólo algunas (las salsas)', () => {
    const items = alternarExtra(alternarExtra(ia, 'manteca', vacia), 'salsa-blanca', vacia);
    expect(quitarExtras(items)).toEqual(ia);
    expect(quitarExtras(items, SALSAS).map((i) => i.extra)).toEqual([undefined, undefined, 'manteca']);
  });
});

describe('chipsDetectados', () => {
  test('lo que ya encontró la IA no se ofrece', () => {
    const items = [deIa('Aceite de oliva'), deIa('Fideos con tuco'), deIa('Pan')];
    expect([...chipsDetectados(items)].sort()).toEqual(['aceite', 'salsa']);
    expect([...chipsDetectados([deIa('Manteca'), deIa('Papas con mayonesa')])].sort()).toEqual([
      'manteca',
      'mayonesa',
    ]);
    expect([...chipsDetectados([deIa('Hamburguesa con ketchup')])]).toEqual(['salsa']);
  });

  test('"Atún en aceite", "Medialuna de manteca" o "Ravioles (sin salsa)" no cuentan', () => {
    const items = [deIa('Atún en aceite'), deIa('Medialuna de manteca'), deIa('Ravioles (sin salsa)')];
    expect(chipsDetectados(items).size).toBe(0);
  });

  test('también cuentan los ingredientes de un plato: la mayonesa de la hamburguesa', () => {
    const hamburguesa = resolverItemsFoto(
      [
        {
          nombre: 'Hamburguesa con pan',
          gramos: 100,
          kcal: 250,
          proteinas: 10,
          carbos: 20,
          grasas: 10,
          confianza: 0.8,
          ingredientes: [
            { nombre: 'Pan de hamburguesa', gramos: 80, estado: 'no-aplica', kcal: 220, proteinas: 8, carbos: 40, grasas: 3 },
            { nombre: 'Mayonesa', gramos: 10, estado: 'no-aplica', kcal: 70, proteinas: 0, carbos: 0, grasas: 8 },
          ],
        },
      ],
      vacia,
    );
    expect([...chipsDetectados(hamburguesa)]).toEqual(['mayonesa']);
  });

  test('lo agregado en la tarjeta no esconde su chip', () => {
    expect(chipsDetectados(alternarExtra([], 'aceite', vacia)).size).toBe(0);
  });
});
