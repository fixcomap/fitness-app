// Porciones genéricas: cucharadita (5 ml), cucharada (15 ml), taza (240 ml) y vaso (200 ml).
import { buscarAlimentoDeItem } from '../coach/alimentoDeAccion';
import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import { leerDiarioGuardado, nuevoRegistro } from './diario';
import {
  cambiarModo,
  cambiarPorcion,
  cantidadInicial,
  medidasDe,
  conPorcionesDeCantidad,
  gramosDe,
  llevaGenericas,
  porcionesDe,
  textoCantidad,
  type Cantidad,
} from './porciones';

const casera = (id: string) => ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!;
const nombres = (a: Alimento) => porcionesDe(a).map((p) => `${p.nombre} ${p.gramos}${p.estimada ? ' ≈' : ''}`);
// Una granola creada a mano, sin porción ni densidad.
const granola: Alimento = { ...casera('avena'), id: 'propio:granola', nombre: 'Granola', origen: 'propio', porciones: [] };
delete (granola as Partial<Alimento>).densidad;

describe('quién las lleva', () => {
  test('los que tienen densidad (y los líquidos) y los que no tienen porción propia', () => {
    expect(llevaGenericas(casera('miel'))).toBe(true);
    expect(llevaGenericas(casera('leche-entera'))).toBe(true);
    expect(llevaGenericas(granola)).toBe(true);
  });

  test('no los que tienen su porción y no se sirven con cuchara ni taza, ni los platos', () => {
    for (const id of ['milanesa-carne-frita', 'banana', 'pizza-muzzarella']) {
      expect(llevaGenericas(casera(id))).toBe(false);
      expect(porcionesDe(casera(id))).toBe(casera(id).porciones);
    }
    expect(llevaGenericas({ ...granola, origen: 'plato' })).toBe(false);
  });
});

describe('en gramos con la densidad', () => {
  test('miel (1,4 g/ml): su cucharada de 21 g gana; el resto, genéricas exactas', () => {
    expect(nombres(casera('miel'))).toEqual(['cucharada 21 ≈', 'cucharadita 7', 'taza 336', 'vaso 280']);
  });

  test('leche (1,03 g/ml): su taza de 250 g gana a la de 240 ml; el vaso de 200 ml son 206 g', () => {
    expect(nombres(casera('leche-entera'))).toEqual(['taza 250 ≈', 'cucharadita 5.2', 'cucharada 15.5', 'vaso 206']);
  });

  test('aceite (0,92): ya tiene cucharada y cucharadita; suma taza y vaso', () => {
    expect(nombres(casera('aceite'))).toEqual(['cucharada 13.5 ≈', 'cucharadita 4.5 ≈', 'taza 220.8', 'vaso 184']);
  });

  test('sin densidad conocida: con 1 g/ml y estimadas', () => {
    expect(nombres(granola)).toEqual(['cucharadita 5 ≈', 'cucharada 15 ≈', 'taza 240 ≈', 'vaso 200 ≈']);
  });
});

describe('al usarlas', () => {
  const miel = casera('miel');
  const cucharaditas = (unidades: number): Cantidad => ({ modo: 'unidades', unidades, porcion: 1 });

  test('se eligen como cualquier porción: gramos y texto', () => {
    expect(cambiarPorcion(miel, { modo: 'unidades', unidades: 2, porcion: 0 }, 1)).toEqual(cucharaditas(2));
    expect(gramosDe(miel, cucharaditas(2))).toBe(14);
    expect(textoCantidad(miel, cucharaditas(1))).toBe('1 cucharadita');
  });

  test('al cargarla al diario, el alimento se guarda con todas sus porciones (lo guardado no depende de la regla)', () => {
    const r = nuevoRegistro('2026-12-03', 'desayuno', miel, cucharaditas(2), new Date(2026, 11, 3, 8), 'r1');
    expect(r.alimento.porciones.map((p) => p.nombre)).toEqual(['cucharada', 'cucharadita', 'taza', 'vaso']);
    // mismas porciones, mismos índices: sigue siendo la cucharadita
    expect(porcionesDe(r.alimento)).toEqual(porcionesDe(miel));
    expect(textoCantidad(r.alimento, r.cantidad)).toBe('2 cucharaditas');
    const [leido] = leerDiarioGuardado(JSON.parse(JSON.stringify([r])));
    expect(leido.cantidad).toEqual(cucharaditas(2));
    expect(gramosDe(leido.alimento, leido.cantidad)).toBe(14);
  });

  test('con una porción propia, el alimento se guarda como está', () => {
    const propia: Cantidad = { modo: 'unidades', unidades: 1, porcion: 0 };
    expect(conPorcionesDeCantidad(miel, propia)).toBe(miel);
    expect(conPorcionesDeCantidad(miel, { modo: 'gramos', gramos: 20 })).toBe(miel);
    expect(conPorcionesDeCantidad(miel, { ...propia, porcion: 9 })).toBe(miel);
  });

  test('el coach también las encuentra: "un vaso de leche" es el vaso de 206 g', () => {
    const { alimento, cantidad } = buscarAlimentoDeItem(
      {
        busqueda: 'leche entera',
        estado: 'no-aplica',
        estadoAsumido: false,
        cantidad: { unidades: 1, porcion: 'vaso', gramosPorUnidad: 200 },
        estimado: { kcal: 61, proteinas: 3.2, carbos: 4.8, grasas: 3.3 },
      },
      { recientes: [], propios: [] },
    );
    expect(alimento.id).toBe('casera:leche-entera');
    expect(textoCantidad(alimento, cantidad)).toBe('1 vaso');
    expect(gramosDe(alimento, cantidad)).toBe(206);
  });
});

describe('cantidad inicial: las genéricas nunca son la opción de entrada', () => {
  // Un envasado de Open Food Facts sin porción declarada ni ml.
  const galletitas: Alimento = { ...granola, id: 'off:7790040000000', nombre: 'Galletitas', origen: 'envasado' };

  test('sin densidad conocida (creado a mano, envasado sin porción): arranca en 100 g, como antes', () => {
    expect(cantidadInicial(granola)).toEqual({ modo: 'gramos', gramos: 100 });
    expect(cantidadInicial(galletitas)).toEqual({ modo: 'gramos', gramos: 100 });
  });

  test('las genéricas les quedan en Unidades, estimadas (≈), si se eligen a mano', () => {
    expect(medidasDe(granola)).toEqual(['unidades', 'gramos']);
    expect(porcionesDe(granola).every((p) => p.estimada)).toBe(true);
    expect(cambiarModo(granola, cantidadInicial(granola), 'unidades')).toEqual({ modo: 'unidades', unidades: 0.5, porcion: 3 });
  });

  test('con densidad o líquidos, como hasta ahora: su porción propia, o ml', () => {
    expect(cantidadInicial(casera('miel'))).toEqual({ modo: 'unidades', unidades: 1, porcion: 0 }); // su cucharada
    expect(cantidadInicial(casera('arroz'))).toEqual({ modo: 'unidades', unidades: 1, porcion: 0 }); // su plato
    expect(cantidadInicial(casera('leche-entera'))).toEqual({ modo: 'ml', ml: 240, litros: false });
  });
});
