import { leerAlimento, subtituloAlimento } from './alimentos';
import { alimentosRecientes, nuevoRegistro } from './diario';
import {
  alimentoManual,
  BORRADOR_MANUAL_VACIO,
  cambiarFavorito,
  cambiarGuardar,
  erroresManual,
  kcalSugeridas,
  NOMBRE_MANUAL,
  OPCIONES_GUARDADO_INICIALES,
  type BorradorManual,
} from './manual';
import { cantidadInicial, detalleCantidad, nutrientesCantidad } from './porciones';

const borrador = (b: Partial<BorradorManual>): BorradorManual => ({ ...BORRADOR_MANUAL_VACIO, ...b });
// Un alfajor: porción de 50 g, 220 kcal, 3 g de proteínas, 30 g de carbos y 10 g de grasas.
const alfajor = borrador({ porcionGramos: '50', kcal: '220', proteinas: '3', carbos: '30', grasas: '10' });

test('la porción arranca en 100 g', () => {
  expect(BORRADOR_MANUAL_VACIO.porcionGramos).toBe('100');
});

describe('kcalSugeridas', () => {
  test('P×4 + C×4 + G×9, con coma decimal', () => {
    expect(kcalSugeridas(borrador({ proteinas: '3', carbos: '30', grasas: '10' }))).toBe(222);
    expect(kcalSugeridas(borrador({ proteinas: '2,5', carbos: '0', grasas: '1,5' }))).toBe(24); // 10 + 13,5
  });

  test('sin todos los macros, nada', () => {
    expect(kcalSugeridas(borrador({ proteinas: '3', carbos: '30' }))).toBeNull();
  });
});

describe('erroresManual', () => {
  test('proteínas, carbos y grasas son obligatorios (0 vale)', () => {
    expect(Object.keys(erroresManual(BORRADOR_MANUAL_VACIO)).sort()).toEqual(['carbos', 'grasas', 'proteinas']);
    expect(erroresManual(borrador({ proteinas: '0', carbos: '0', grasas: '0' }))).toEqual({});
  });

  test('kcal y nombre son opcionales', () => {
    expect(erroresManual(borrador({ ...alfajor, kcal: '', nombre: '' }))).toEqual({});
  });

  test('la porción tiene que estar y ser razonable', () => {
    expect(erroresManual(borrador({ ...alfajor, porcionGramos: '' })).porcionGramos).toBeDefined();
    expect(erroresManual(borrador({ ...alfajor, porcionGramos: '0' })).porcionGramos).toBeDefined();
    expect(erroresManual(borrador({ ...alfajor, porcionGramos: '2500' })).porcionGramos).toBeDefined();
  });

  test('los valores tienen que entrar en la porción, como en Crear alimento', () => {
    // 60 g de grasas en 50 g de porción.
    expect(erroresManual(borrador({ ...alfajor, grasas: '60' })).grasas).toBeDefined();
    // 600 kcal en 50 g: más de 900 cada 100 g.
    expect(erroresManual(borrador({ ...alfajor, kcal: '600' })).kcal).toBeDefined();
    expect(erroresManual(borrador({ ...alfajor, proteinas: 'tres' })).proteinas).toBeDefined();
  });
});

describe('alimentoManual', () => {
  test('con errores, nada', () => {
    expect(alimentoManual(BORRADOR_MANUAL_VACIO, 'x', false)).toBeNull();
  });

  test('sin guardar: sólo para ese día, valores cada 100 g y la porción de la etiqueta', () => {
    const a = alimentoManual(alfajor, 'x', false);
    expect(a).toMatchObject({
      id: 'manual:x',
      origen: 'manual',
      nombre: NOMBRE_MANUAL,
      kcal: 440,
      proteinas: 6,
      carbos: 60,
      grasas: 20,
      porciones: [{ nombre: 'porción', plural: 'porciones', gramos: 50, estimada: false }],
    });
    if (!a) throw new Error('debería armarse');
    expect(nutrientesCantidad(a, { modo: 'unidades', unidades: 1, porcion: 0 })).toEqual({
      kcal: 220,
      proteinas: 3,
      carbos: 30,
      grasas: 10,
    });
    // Ahora sí hay gramos: la porción pesa de verdad.
    expect(detalleCantidad(a, { modo: 'unidades', unidades: 1, porcion: 0 })).toBe('1 porción · 50 g');
    expect(nutrientesCantidad(a, { modo: 'gramos', gramos: 75 }).kcal).toBe(330);
    expect(subtituloAlimento(a)).toBe('Cargado a mano · 440 kcal / 100 g');
  });

  test('guardado: un alimento propio, con el nombre escrito', () => {
    const a = alimentoManual(borrador({ ...alfajor, nombre: '  Alfajor de maicena ' }), 'x', true);
    expect(a).toMatchObject({ id: 'propio:x', origen: 'propio', nombre: 'Alfajor de maicena', kcal: 440 });
  });

  test('sin kcal, usa las de los macros', () => {
    const a = alimentoManual(borrador({ ...alfajor, kcal: '' }), 'x', false);
    if (!a) throw new Error('debería armarse');
    expect(nutrientesCantidad(a, { modo: 'unidades', unidades: 1, porcion: 0 }).kcal).toBe(222);
  });

  test('se guarda y se lee igual', () => {
    const a = alimentoManual(alfajor, 'x', false);
    expect(leerAlimento(JSON.parse(JSON.stringify(a)))).toEqual(a);
  });

  test('sin guardar no aparece en recientes; guardado, sí', () => {
    const cantidad = { modo: 'unidades', unidades: 1, porcion: 0 } as const;
    const suelto = alimentoManual(alfajor, 'suelto', false);
    const guardado = alimentoManual(alfajor, 'guardado', true);
    if (!suelto || !guardado) throw new Error('deberían armarse');
    const registros = [
      nuevoRegistro('2026-11-30', 'merienda', guardado, cantidad, new Date(2026, 10, 30, 17), 'a'),
      nuevoRegistro('2026-11-30', 'merienda', suelto, cantidad, new Date(2026, 10, 30, 18), 'b'),
    ];
    expect(alimentosRecientes(registros).map((x) => x.id)).toEqual(['propio:guardado']);
  });
});

describe('guardar en mis alimentos y agregar a favoritos', () => {
  test('arrancan apagados', () => {
    expect(OPCIONES_GUARDADO_INICIALES).toEqual({ guardar: false, favorito: false });
  });

  test('prender favoritos prende guardar', () => {
    expect(cambiarFavorito(OPCIONES_GUARDADO_INICIALES, true)).toEqual({ guardar: true, favorito: true });
  });

  test('apagar favoritos deja guardar como estaba', () => {
    expect(cambiarFavorito({ guardar: true, favorito: true }, false)).toEqual({ guardar: true, favorito: false });
  });

  test('apagar guardar apaga favoritos; prenderlo no prende favoritos', () => {
    expect(cambiarGuardar({ guardar: true, favorito: true }, false)).toEqual({ guardar: false, favorito: false });
    expect(cambiarGuardar(OPCIONES_GUARDADO_INICIALES, true)).toEqual({ guardar: true, favorito: false });
  });
});

describe('Agregar manual con la porción en ml', () => {
  // Una gaseosa: porción de 250 ml, 105 kcal, todo carbos.
  const gaseosa = borrador({ porcionGramos: '250', unidadPorcion: 'ml', proteinas: '0', carbos: '26', grasas: '0', kcal: '105' });

  test('arranca en g', () => {
    expect(BORRADOR_MANUAL_VACIO.unidadPorcion).toBe('g');
    expect(alimentoManual(alfajor, '1', false)).not.toHaveProperty('liquido');
  });

  test('en ml queda líquido (densidad 1) y se carga en ml: la porción entera', () => {
    for (const guardar of [false, true]) {
      const a = alimentoManual(gaseosa, '1', guardar)!;
      expect(a).toMatchObject({ densidad: 1, liquido: true, kcal: 42 });
      expect(cantidadInicial(a)).toEqual({ modo: 'ml', ml: 250, litros: false });
      expect(nutrientesCantidad(a, cantidadInicial(a)).kcal).toBe(105);
      expect(detalleCantidad(a, cantidadInicial(a))).toBe('250 ml · 250 g');
    }
  });

  test('el error de la porción, en ml', () => {
    expect(erroresManual({ ...gaseosa, porcionGramos: '' }).porcionGramos).toBe('Escribí cuántos ml tiene la porción.');
  });
});
