import { ErrorApi } from '../api';
import { ALIMENTOS_CASEROS, esAproximado, type Alimento } from './alimentos';
import { ALIMENTOS_COMUNES, COMUNES_VERIFICADOS } from './comunes';
import { nuevoRegistro } from './diario';
import {
  baseDeFoto,
  esDeLaTabla,
  textoTabla,
  agregarIngrediente,
  cambiarIngrediente,
  conCantidad,
  errorFoto,
  FUENTE_ESTIMADO_FOTO,
  FUENTE_PLATO_FOTO,
  itemComidaDeFoto,
  quitarIngrediente,
  leerResultadoFoto,
  redimension,
  registrosConFoto,
  resolverItemsFoto,
  SIN_COMIDA,
  type IngredienteFoto,
  type ItemFoto,
  type ItemResultado,
} from './fotoIa';
import { gramosDe, nutrientesCantidad } from './porciones';

const casera = (id: string) => ALIMENTOS_CASEROS.find((a) => a.id === `casera:${id}`)!;
const foto = (cambios: Partial<ItemFoto> = {}): ItemFoto => ({
  nombre: 'Arroz blanco',
  gramos: 150,
  kcal: 195,
  proteinas: 4,
  carbos: 42,
  grasas: 0.5,
  confianza: 0.8,
  ...cambios,
});
const vacia = { recientes: [], propios: [] };

describe('redimension', () => {
  test('el lado mayor queda en 1600 px, conservando la proporción', () => {
    expect(redimension(4032, 3024)).toEqual({ width: 1600 }); // iPhone horizontal
    expect(redimension(3024, 4032)).toEqual({ height: 1600 }); // iPhone vertical
    expect(redimension(2000, 2000)).toEqual({ width: 1600 });
  });

  test('si ya es chica, o no se sabe el tamaño, no se toca', () => {
    expect(redimension(1600, 1200)).toBeNull();
    expect(redimension(800, 600)).toBeNull();
    expect(redimension(0, 0)).toBeNull();
    expect(redimension(NaN, 3000)).toBeNull();
  });
});

describe('leerResultadoFoto', () => {
  test('lee los alimentos y saltea los que no se entienden', () => {
    expect(leerResultadoFoto({ items: [foto(), { nombre: '' }, { ...foto(), gramos: 0 }, 'x'], total: {} })).toEqual([
      foto(),
    ]);
  });

  test('sin lista, null; una lista vacía es que no hay comida', () => {
    expect(leerResultadoFoto(null)).toBeNull();
    expect(leerResultadoFoto({ total: {} })).toBeNull();
    expect(leerResultadoFoto({ items: [] })).toEqual([]);
  });

  test('la confianza queda entre 0 y 1', () => {
    expect(leerResultadoFoto({ items: [foto({ confianza: 3 })] })?.[0].confianza).toBe(1);
    expect(leerResultadoFoto({ items: [{ ...foto(), confianza: 'alta' }] })?.[0].confianza).toBe(0);
  });
});

describe('itemComidaDeFoto', () => {
  test('como un ítem del coach: busca por nombre, en gramos, con lo estimado pasado a 100 g', () => {
    expect(itemComidaDeFoto(foto())).toEqual({
      busqueda: 'Arroz blanco',
      estado: 'no-aplica',
      estadoAsumido: false,
      cantidad: { gramos: 150 },
      estimado: { kcal: 130, proteinas: 2.7, carbos: 28, grasas: 0.3 },
    });
  });

  test('una porción chiquita no pasa los máximos de la app por 100 g', () => {
    const aceite = itemComidaDeFoto(
      foto({ nombre: 'Aceite', gramos: 5, kcal: 50, grasas: 6, carbos: 0, proteinas: 0 }),
    );
    expect(aceite.estimado.kcal).toBe(900);
    expect(aceite.estimado.grasas).toBe(100);
  });
});

describe('resolverItemsFoto', () => {
  test('lo que está en la base usa sus valores; lo que no, lo estimado por la IA como aproximado', () => {
    const [arroz, raro] = resolverItemsFoto(
      [foto(), foto({ nombre: 'Guiso de lentejas con chorizo', confianza: 0.3 })],
      vacia,
    );
    expect(arroz.donde).toBe('casera');
    expect(arroz.alimento).toBe(casera('arroz'));
    expect(gramosDe(arroz.alimento, arroz.cantidad)).toBe(150);
    expect(arroz.confianza).toBe(0.8);
    expect(raro.donde).toBe('estimado');
    expect(esAproximado(raro.alimento)).toBe(true);
    expect(raro.alimento.fuente).toBe(FUENTE_ESTIMADO_FOTO);
    expect(raro.alimento.kcal).toBe(130);
    expect(raro.confianza).toBe(0.3);
  });

  test('primero lo que ya comió (recientes), como el coach', () => {
    const propio: Alimento = { ...casera('arroz'), id: 'propio:1', origen: 'propio' };
    expect(resolverItemsFoto([foto()], { recientes: [propio], propios: [] })[0]).toMatchObject({
      alimento: propio,
      donde: 'reciente',
    });
  });
});

// ── Platos con ingredientes ──

const ingrediente = (nombre: string, gramos: number, cambios: Partial<IngredienteFoto> = {}): IngredienteFoto => ({
  nombre,
  gramos,
  estado: 'no-aplica',
  kcal: gramos * 2,
  proteinas: gramos / 10,
  carbos: gramos / 10,
  grasas: gramos / 20,
  ...cambios,
});
const hamburguesaFoto = foto({
  nombre: 'Hamburguesa con pan',
  gramos: 210,
  kcal: 526,
  ingredientes: [
    ingrediente('Pan de hamburguesa', 75),
    ingrediente('Hamburguesa de carne (sólo la medalla)', 90, { estado: 'cocido' }),
    ingrediente('Pepinillos agridulces', 15),
    ingrediente('Mayonesa', 10),
  ],
});
const plato = (items: readonly ItemResultado[], i = 0) => items[i].alimento.ingredientes ?? [];
const gramosIngredientes = (items: readonly ItemResultado[], i = 0) => plato(items, i).map((x) => x.gramos);

describe('leerResultadoFoto con ingredientes', () => {
  test('lee los ingredientes de un plato', () => {
    expect(leerResultadoFoto({ items: [hamburguesaFoto] })).toEqual([hamburguesaFoto]);
  });

  test('si alguno no se entiende, el plato queda entero (sin ingredientes); sin estado, no-aplica', () => {
    const roto = { ...hamburguesaFoto, ingredientes: [ingrediente('Pan', 75), { nombre: 'Medalla' }] };
    expect(leerResultadoFoto({ items: [roto] })?.[0]).not.toHaveProperty('ingredientes');
    const sinEstado = { ...foto(), ingredientes: [{ ...ingrediente('Pan', 75), estado: 'frito' }, ingrediente('Queso', 20)] };
    expect(leerResultadoFoto({ items: [sinEstado] })?.[0].ingredientes?.[0].estado).toBe('no-aplica');
    expect(leerResultadoFoto({ items: [{ ...foto(), ingredientes: [] }] })?.[0]).toEqual(foto());
  });
});

describe('resolverItemsFoto con ingredientes', () => {
  test('el plato se arma con cada ingrediente buscado en la base; los que no están, aproximados', () => {
    const [hamburguesa] = resolverItemsFoto([hamburguesaFoto], vacia);
    expect(hamburguesa.donde).toBe('plato');
    expect(hamburguesa.alimento).toMatchObject({
      id: 'plato:hamburguesa con pan',
      nombre: 'Hamburguesa con pan',
      origen: 'plato',
      fuente: FUENTE_PLATO_FOTO,
    });
    const ingredientes = plato([hamburguesa]);
    expect(ingredientes.map((i) => i.alimento.id)).toEqual([
      'casera:pan-hamburguesa',
      'casera:hamburguesa-carne',
      'estimado:pepinillos agridulces',
      'casera:mayonesa',
    ]);
    expect(ingredientes.map((i) => esAproximado(i.alimento))).toEqual([false, false, true, false]);
    expect(ingredientes[2].alimento.fuente).toBe(FUENTE_ESTIMADO_FOTO);
    expect(gramosIngredientes([hamburguesa])).toEqual([75, 90, 15, 10]);
    // el plato pesa y vale lo que suman sus ingredientes
    expect(hamburguesa.cantidad).toEqual({ modo: 'gramos', gramos: 190 });
    const suma = ingredientes.reduce((t, i) => t + nutrientesCantidad(i.alimento, { modo: 'gramos', gramos: i.gramos }).kcal, 0);
    expect(Math.abs(nutrientesCantidad(hamburguesa.alimento, hamburguesa.cantidad).kcal - suma)).toBeLessThanOrEqual(1);
  });

  test('un ingrediente nunca es otro plato de Recientes, y crudo/cocido cuenta al buscarlo', () => {
    const [anterior] = resolverItemsFoto([hamburguesaFoto], vacia);
    const conPlato = { recientes: [{ ...anterior.alimento, nombre: 'Mayonesa' }], propios: [] };
    expect(plato(resolverItemsFoto([hamburguesaFoto], conPlato))[3].alimento.id).toBe('casera:mayonesa');
    expect(itemComidaDeFoto(ingrediente('Lentejas', 100, { estado: 'cocido' })).estado).toBe('cocido');
    const guiso = (estado: IngredienteFoto['estado']) =>
      foto({ nombre: 'Guiso', ingredientes: [ingrediente('Lentejas', 100, { estado }), ingrediente('Zapallo', 80)] });
    // cocidas: las "Lentejas hervidas" de la base; para crudas, las hervidas no sirven
    expect(plato(resolverItemsFoto([guiso('cocido')], vacia))[0].alimento.nombre).toBe('Lentejas hervidas');
    expect(plato(resolverItemsFoto([guiso('crudo')], vacia))[0].alimento.nombre).not.toBe('Lentejas hervidas');
  });

  test('un ingrediente se toma de la base sólo con el mismo nombre o una palabra de más; si no, aproximado', () => {
    const conIngrediente = (nombre: string, estado: IngredienteFoto['estado'] = 'no-aplica') =>
      plato(resolverItemsFoto([foto({ nombre: 'Plato', ingredientes: [ingrediente(nombre, 100, { estado }), ingrediente('Zapallo', 80)] })], vacia))[0].alimento;
    expect(conIngrediente('Arroz').id).toBe('casera:arroz'); // "Arroz blanco": una palabra de más
    expect(conIngrediente('Mayonesa').id).toBe('casera:mayonesa'); // el mismo nombre
    // "Guiso de lentejas" tiene dos palabras de más: no es el ingrediente "Lentejas"; crudas son las secas
    expect(conIngrediente('Lentejas', 'crudo').id).toBe('casera:lentejas-secas');
    const porotos = conIngrediente('Porotos', 'crudo');
    expect(porotos).toMatchObject({ nombre: 'Porotos (crudo)', origen: 'estimado', fuente: FUENTE_ESTIMADO_FOTO });
    expect(porotos.kcal).toBe(200); // lo que estimó la IA, cada 100 g
    expect(esAproximado(porotos)).toBe(true);
  });

  test('el plato entero (no un ingrediente) se sigue buscando como antes, con cualquier parecido', () => {
    // "Guiso" sólo se parece a guisos con dos palabras de más ("Guiso de carne"…): un plato sí los toma
    expect(resolverItemsFoto([foto({ nombre: 'Guiso' })], vacia)[0].alimento.nombre).toMatch(/^Guiso de /);
    const comoIngrediente = foto({ nombre: 'Plato', ingredientes: [ingrediente('Guiso', 100), ingrediente('Pan', 50)] });
    expect(plato(resolverItemsFoto([comoIngrediente], vacia))[0].alimento.origen).toBe('estimado');
  });

  test('si los ingredientes pesarían más de 2 kg, el plato va entero, como antes', () => {
    const grande = { ...hamburguesaFoto, ingredientes: [ingrediente('Pan', 1500), ingrediente('Queso', 600)] };
    const [item] = resolverItemsFoto([grande], vacia);
    expect(item.alimento.origen).not.toBe('plato');
    expect(item.alimento.ingredientes).toBeUndefined();
  });
});

describe('editar un plato del resultado', () => {
  const items = () => [...resolverItemsFoto([hamburguesaFoto, foto()], vacia)];

  test('el − y + del plato escalan los ingredientes en proporción', () => {
    const [hamburguesa] = items();
    const doble = conCantidad(hamburguesa, { modo: 'gramos', gramos: 380 });
    expect(gramosIngredientes([doble])).toEqual([150, 180, 30, 20]);
    expect(doble.cantidad).toEqual({ modo: 'gramos', gramos: 380 });
    const [, arroz] = items();
    expect(conCantidad(arroz, { modo: 'gramos', gramos: 200 })).toEqual({ ...arroz, cantidad: { modo: 'gramos', gramos: 200 } });
  });

  test('cambiar un ingrediente cambia lo que pesa el plato; los demás ítems no se tocan', () => {
    const antes = items();
    const despues = cambiarIngrediente(antes, 0, 1, 120);
    expect(gramosIngredientes(despues)).toEqual([75, 120, 15, 10]);
    expect(despues[0].cantidad).toEqual({ modo: 'gramos', gramos: 220 });
    expect(despues[0].alimento.kcal).not.toBe(antes[0].alimento.kcal);
    expect(despues[1]).toBe(antes[1]);
    expect(gramosIngredientes(cambiarIngrediente(antes, 0, 3, 0))).toEqual([75, 90, 15, 1]); // mínimo 1 g
  });

  test('sacar un ingrediente; sacar el último saca el plato', () => {
    let lista = quitarIngrediente(items(), 0, 2);
    expect(plato(lista).map((i) => i.alimento.nombre)).not.toContain('Pepinillos agridulces');
    expect(lista[0].cantidad).toEqual({ modo: 'gramos', gramos: 175 });
    for (let k = 0; k < 3; k++) lista = quitarIngrediente(lista, 0, 0);
    expect(lista.map((i) => i.alimento.nombre)).toEqual(['Arroz blanco']);
  });

  test('agregar un ingrediente (del buscador): va al final y el plato suma sus gramos y kcal', () => {
    const antes = items();
    const queso = casera('queso-cremoso');
    const despues = agregarIngrediente(antes, 0, queso, 20);
    expect(plato(despues).map((i) => i.alimento.id).at(-1)).toBe(queso.id);
    expect(despues[0].cantidad).toEqual({ modo: 'gramos', gramos: 210 });
    const kcal = (lista: readonly ItemResultado[]) => nutrientesCantidad(lista[0].alimento, lista[0].cantidad).kcal;
    expect(Math.abs(kcal(despues) - kcal(antes) - (queso.kcal * 20) / 100)).toBeLessThanOrEqual(1);
    expect(despues[1]).toBe(antes[1]);
  });

  test('un plato no puede ser ingrediente de otro; a algo que no es plato no se le agregan', () => {
    const antes = items();
    expect(agregarIngrediente(antes, 0, antes[0].alimento, 100)).toEqual(antes);
    expect(agregarIngrediente(antes, 1, casera('arroz'), 100)).toEqual(antes);
  });

  test('índices que no existen o un ítem que no es plato: no cambia nada', () => {
    const antes = items();
    expect(cambiarIngrediente(antes, 1, 0, 50)).toEqual(antes);
    expect(quitarIngrediente(antes, 0, 9)).toEqual(antes);
    expect(quitarIngrediente(antes, 5, 0)).toEqual(antes);
  });

  test('al diario va el plato con sus ingredientes, pesando lo que suman', () => {
    const ahora = new Date(2026, 11, 3, 13, 0);
    const [hamburguesa] = cambiarIngrediente(items(), 0, 0, 100);
    const [registro] = registrosConFoto([], '2026-12-03', 'almuerzo', [hamburguesa], ahora, '2026-12-03', () => 'r1');
    expect(registro.alimento).toBe(hamburguesa.alimento);
    expect(registro.cantidad).toEqual({ modo: 'gramos', gramos: 215 });
  });
});

describe('registrosConFoto', () => {
  test('agrega cada alimento a esa comida y ese día, sin tocar lo que había', () => {
    const ahora = new Date(2026, 10, 27, 13, 0);
    const antes = [
      nuevoRegistro('2026-11-27', 'desayuno', casera('arroz'), { modo: 'gramos', gramos: 50 }, ahora, 'r0'),
    ];
    const ids = ['r1', 'r2'];
    const items = resolverItemsFoto([foto(), foto({ nombre: 'Empanada de carne', gramos: 90 })], vacia);
    const despues = registrosConFoto(antes, '2026-11-27', 'almuerzo', items, ahora, '2026-11-27', () => ids.shift()!);
    expect(despues.map((r) => [r.id, r.comida, r.dia, r.alimento.nombre])).toEqual([
      ['r0', 'desayuno', '2026-11-27', 'Arroz blanco'],
      ['r1', 'almuerzo', '2026-11-27', 'Arroz blanco'],
      ['r2', 'almuerzo', '2026-11-27', 'Empanada de carne'],
    ]);
    expect(antes).toHaveLength(1);
  });
});

describe('errorFoto', () => {
  test('429 y 503: el mensaje de la API, sin reintentar', () => {
    const limite = 'Llegaste al límite de 10 fotos por hoy. Mañana tenés 10 fotos de nuevo.';
    expect(errorFoto(new ErrorApi('limite', limite, 429))).toEqual({ mensaje: limite, reintentar: false });
    expect(errorFoto(new ErrorApi('no-disponible', 'La IA no está disponible', 503)).reintentar).toBe(false);
  });

  test('422: no encontró comida', () => {
    expect(errorFoto(new ErrorApi('pedido', 'x', 422))).toEqual({ mensaje: SIN_COMIDA, reintentar: false });
  });

  test('red o tiempo: probá de nuevo, con la misma foto', () => {
    for (const tipo of ['red', 'tiempo'] as const) {
      const r = errorFoto(new ErrorApi(tipo, 'x'));
      expect(r.reintentar).toBe(true);
      expect(r.mensaje).toMatch(/probá de nuevo/);
    }
  });

  test('foto ilegible (413/415), servidor u otro error', () => {
    expect(errorFoto(new ErrorApi('pedido', 'x', 413))).toEqual({
      mensaje: 'No pudimos leer la foto. Probá con otra.',
      reintentar: false,
    });
    expect(errorFoto(new ErrorApi('servidor', 'x', 502)).reintentar).toBe(true);
    expect(errorFoto(new Error('raro')).reintentar).toBe(true);
  });
});

describe('la tabla en vez de la IA', () => {
  const comun = (nombre: string) => ALIMENTOS_COMUNES.find((a) => a.nombre === nombre)!;

  test('si coincide con una casera, valen los de la tabla por gramo, no las kcal de la IA', () => {
    // La IA dijo 500 kcal para 150 g de arroz: la tabla manda.
    const [r] = resolverItemsFoto([foto({ kcal: 500, proteinas: 1, carbos: 1, grasas: 30 })], vacia);
    const arroz = r.alimento;
    expect(arroz.origen).toBe('casera');
    expect(esDeLaTabla(arroz)).toBe(true);
    const valores = nutrientesCantidad(arroz, r.cantidad);
    expect(valores.kcal).toBeCloseTo((arroz.kcal * 150) / 100, 0);
    expect(valores.kcal).not.toBeCloseTo(500, -1);
  });

  test('un común verificado a mano también es tabla; uno solo de Open Food Facts no', () => {
    const [coca] = resolverItemsFoto([foto({ nombre: 'Coca-Cola Sabor Original', gramos: 350, kcal: 200 })], vacia);
    expect(coca.donde).toBe('comun');
    expect(coca.alimento.id).toBe(comun('Coca-Cola Sabor Original').id);
    expect(esDeLaTabla(coca.alimento)).toBe(true);
    expect(COMUNES_VERIFICADOS.some((a) => a.nombre === 'Schweppes Tónica')).toBe(false);
    const [tonica] = resolverItemsFoto([foto({ nombre: 'Schweppes Tónica', gramos: 350, kcal: 120 })], vacia);
    expect(tonica.donde).toBe('estimado');
    expect(esDeLaTabla(tonica.alimento)).toBe(false);
  });

  test('un estimado de antes en Recientes (valores de la IA) no le gana a la tabla', () => {
    const estimadoViejo: Alimento = { ...casera('arroz'), id: 'estimado:arroz blanco', origen: 'estimado', kcal: 400 };
    const [r] = resolverItemsFoto([foto()], { recientes: [estimadoViejo], propios: [] });
    expect(r.alimento.origen).toBe('casera');
  });

  test('en un plato, los ingredientes de la tabla y los estimados, y el texto de cuáles salieron de la tabla', () => {
    const plato = foto({
      nombre: 'Arroz con pollo',
      ingredientes: [
        { nombre: 'Arroz blanco', gramos: 150, kcal: 300, proteinas: 4, carbos: 42, grasas: 0.5, estado: 'cocido' },
        { nombre: 'Salsa misteriosa', gramos: 30, kcal: 60, proteinas: 1, carbos: 5, grasas: 4, estado: 'no-aplica' },
      ],
    });
    const items = resolverItemsFoto([plato], vacia);
    const ingredientes = (items[0].alimento as Alimento & { ingredientes: { alimento: Alimento }[] }).ingredientes;
    expect(ingredientes.map((i) => esDeLaTabla(i.alimento))).toEqual([true, false]);
    expect(textoTabla(items)).toBe(`Con los valores de la tabla: ${ingredientes[0].alimento.nombre}. Lo demás lo estimó la IA.`);
  });

  test('textoTabla: todo de la tabla, o nada', () => {
    const deTabla = resolverItemsFoto([foto()], vacia);
    expect(textoTabla(deTabla)).toMatch(/^Todo con los valores de la tabla: /);
    expect(textoTabla(resolverItemsFoto([foto({ nombre: 'Salsa misteriosa' })], vacia))).toBeNull();
  });

  test('baseDeFoto: sin los estimados de Recientes y con los comunes verificados', () => {
    const estimado = { ...casera('arroz'), id: 'estimado:x', origen: 'estimado' as const };
    const b = baseDeFoto({ recientes: [estimado, casera('arroz')], propios: [] });
    expect(b.recientes.map((a) => a.origen)).toEqual(['casera']);
    expect(b.comunes).toBe(COMUNES_VERIFICADOS);
  });
});
