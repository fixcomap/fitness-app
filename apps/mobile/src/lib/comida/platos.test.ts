// Platos compuestos (la hamburguesa de la foto): sus ingredientes en el modelo y en el diario.
import {
  agregarIngredienteA,
  cambiarGramosIngrediente,
  corregirIngredienteDe,
  crearPlato,
  esAproximado,
  escalarPlato,
  esPlato,
  leerAlimento,
  platoCambiado,
  platoConIngredientes,
  quitarIngredienteDe,
  subtituloAlimento,
  tieneIngredientesAproximados,
  valoresPlato,
  type Alimento,
  gramosPlato,
  type Ingrediente,
  type Plato,
} from './alimentos';
import {
  alimentosRecientes,
  diaComidas,
  editarPlato,
  editarRegistro,
  leerDiarioGuardado,
  nuevoRegistro,
  nutrientesRegistro,
  type RegistroComida,
} from './diario';
import { corregirAproximado, FUENTE_CORREGIDA } from './aproximados';
import { cantidadInicial, nutrientesDe, pasoCantidad, sumarNutrientes, type Cantidad } from './porciones';

const alimento = (id: string, valores: Partial<Alimento> = {}): Alimento => ({
  id,
  nombre: id,
  origen: 'casera',
  marca: null,
  codigo: null,
  imagen: null,
  kcal: 100,
  proteinas: 10,
  carbos: 10,
  grasas: 1,
  porciones: [],
  fuente: 'prueba',
  ...valores,
});

// Cada 100 g: pan 200 kcal (P 10 / C 20 / G 5) y medalla 100 kcal (P 20 / C 0 / G 2).
const pan = alimento('casera:pan', { kcal: 200, proteinas: 10, carbos: 20, grasas: 5 });
const medalla = alimento('estimado:medalla', { origen: 'estimado', kcal: 100, proteinas: 20, carbos: 0, grasas: 2 });
const ingredientes: Ingrediente[] = [
  { alimento: pan, gramos: 100 },
  { alimento: medalla, gramos: 50 },
];
const hamburguesa = crearPlato({ id: 'plato:1', nombre: 'Hamburguesa con pan', fuente: 'Foto', ingredientes });
const comoPlato = (a: Alimento) => {
  if (!esPlato(a)) throw new Error('no es un plato');
  return a;
};
const gramosDeIngredientes = (a: Alimento) => (a.ingredientes ?? []).map((i) => i.gramos);
const hora = (h: number) => new Date(2026, 11, 3, h);
const almuerzo = (a: Alimento, gramos: number, id = 'r1') =>
  nuevoRegistro('2026-12-03', 'almuerzo', a, { modo: 'gramos', gramos }, hora(13), id);

describe('el plato en el modelo', () => {
  test('sus valores cada 100 g salen de los ingredientes', () => {
    // 150 g: 250 kcal, P 20, C 20, G 6
    expect(valoresPlato(ingredientes)).toEqual({ kcal: 166.67, proteinas: 13.33, carbos: 13.33, grasas: 4 });
    expect(hamburguesa).toMatchObject({ origen: 'plato', porciones: [], kcal: 166.67, ingredientes });
    expect(esPlato(hamburguesa)).toBe(true);
    expect(esPlato(pan)).toBe(false);
  });

  test('entero, suma lo mismo que sus ingredientes', () => {
    const suma = sumarNutrientes(ingredientes.map((i) => nutrientesDe(i.alimento, i.gramos)));
    expect(nutrientesDe(hamburguesa, 150)).toEqual(suma);
    expect(suma).toEqual({ kcal: 250, proteinas: 20, carbos: 20, grasas: 6 });
  });

  test('se propone entero y el subtítulo dice cuántos ingredientes tiene', () => {
    expect(cantidadInicial(hamburguesa)).toEqual({ modo: 'gramos', gramos: 150 });
    expect(subtituloAlimento(hamburguesa)).toBe('Plato con 2 ingredientes · 167 kcal / 100 g');
  });

  test('no es aproximado como plato: lo aproximado es cada ingrediente estimado', () => {
    expect(esAproximado(hamburguesa)).toBe(false);
    expect(esAproximado(medalla)).toBe(true);
  });

  test('escalarlo cambia todos los ingredientes en proporción, cada uno con al menos 1 g', () => {
    expect(gramosDeIngredientes(escalarPlato(hamburguesa, 300))).toEqual([200, 100]);
    expect(gramosDeIngredientes(escalarPlato(hamburguesa, 100))).toEqual([66.7, 33.3]);
    expect(gramosDeIngredientes(escalarPlato(hamburguesa, 1.5))).toEqual([1, 1]);
    expect(escalarPlato(hamburguesa, 300).kcal).toBe(166.67);
  });
});

describe('el plato guardado', () => {
  const guardado = () => JSON.parse(JSON.stringify(hamburguesa));

  test('ida y vuelta por JSON', () => {
    expect(leerAlimento(guardado())).toEqual(hamburguesa);
  });

  test('los valores se recalculan de los ingredientes', () => {
    expect(leerAlimento({ ...guardado(), kcal: 999, grasas: 50 })).toEqual(hamburguesa);
  });

  test('con los ingredientes rotos queda aproximado, con los valores que tenía y sin ingredientes', () => {
    const rotos = [
      undefined,
      [],
      [{ alimento: pan, gramos: 0 }],
      [{ alimento: { nombre: 'sin id' }, gramos: 10 }],
      [{ alimento: hamburguesa, gramos: 100 }], // un plato no lleva otro plato
      [{ alimento: pan, gramos: 1500 }, { alimento: medalla, gramos: 600 }], // pesaría más de 2 kg
    ];
    for (const ingredientesRotos of rotos) {
      const leido = leerAlimento({ ...guardado(), ingredientes: ingredientesRotos });
      expect(leido).toMatchObject({ id: 'plato:1', origen: 'estimado', kcal: 166.67, proteinas: 13.33 });
      expect(leido).not.toHaveProperty('ingredientes');
    }
  });

  test('los demás alimentos no llevan ingredientes, aunque los tengan guardados', () => {
    expect(leerAlimento({ ...pan, ingredientes })).toEqual(pan);
  });
});

describe('el plato en el diario', () => {
  test('cargado entero queda igual, y cuenta lo mismo que sus ingredientes', () => {
    const r = almuerzo(hamburguesa, 150);
    expect(r.alimento).toBe(hamburguesa);
    expect(r.cantidad).toEqual({ modo: 'gramos', gramos: 150 });
    expect(nutrientesRegistro(r)).toEqual({ kcal: 250, proteinas: 20, carbos: 20, grasas: 6 });
  });

  test('cargado con otro peso: los ingredientes se escalan y el registro pesa lo que suman', () => {
    const r = almuerzo(hamburguesa, 300);
    expect(gramosDeIngredientes(r.alimento)).toEqual([200, 100]);
    expect(r.cantidad).toEqual({ modo: 'gramos', gramos: 300 });
    expect(nutrientesRegistro(r).kcal).toBe(500);
  });

  test('el − y + del plato (editar la cantidad) escalan los ingredientes; cambiar la comida no', () => {
    const registros = [almuerzo(hamburguesa, 150)];
    const [menos] = editarRegistro(registros, 'r1', { cantidad: { modo: 'gramos', gramos: 100 } });
    expect(gramosDeIngredientes(menos.alimento)).toEqual([66.7, 33.3]);
    expect(menos.cantidad).toEqual({ modo: 'gramos', gramos: 100 });
    const [cena] = editarRegistro(registros, 'r1', { comida: 'cena' });
    expect(cena.alimento).toBe(hamburguesa);
    expect(cena.comida).toBe('cena');
  });

  test('editar un ingrediente: el plato pasa a pesar y valer lo que suman', () => {
    const registros = [almuerzo(hamburguesa, 150), almuerzo(pan, 50, 'r2')];
    const sinMedalla = [{ alimento: pan, gramos: 80 }];
    const [plato, otro] = editarPlato(registros, 'r1', sinMedalla);
    expect(plato.cantidad).toEqual({ modo: 'gramos', gramos: 80 });
    expect(plato.alimento).toMatchObject({ id: 'plato:1', nombre: 'Hamburguesa con pan', kcal: 200, ingredientes: sinMedalla });
    expect(nutrientesRegistro(plato).kcal).toBe(160);
    expect(otro).toBe(registros[1]);
  });

  test('sin ingredientes se borra el registro; si pesaría de más o no es un plato, no cambia', () => {
    const registros = [almuerzo(hamburguesa, 150), almuerzo(pan, 50, 'r2')];
    expect(editarPlato(registros, 'r1', []).map((r) => r.id)).toEqual(['r2']);
    expect(editarPlato(registros, 'r1', [{ alimento: pan, gramos: 2500 }])).toEqual(registros);
    expect(editarPlato(registros, 'r2', ingredientes)).toEqual(registros);
  });

  test('en los totales del día y en Recientes, como cualquier alimento', () => {
    const registros = [almuerzo(hamburguesa, 150), almuerzo(pan, 50, 'r2')];
    expect(diaComidas(registros, '2026-12-03').totales.kcal).toBe(350);
    expect(alimentosRecientes(registros).map((a) => a.id)).toContain('plato:1');
  });

  test('guardado con otra cantidad, al leerlo pesa lo que suman sus ingredientes', () => {
    const guardado: RegistroComida = { ...almuerzo(hamburguesa, 150), cantidad: { modo: 'gramos', gramos: 400 } };
    const [leido] = leerDiarioGuardado(JSON.parse(JSON.stringify([guardado])));
    expect(leido.cantidad).toEqual({ modo: 'gramos', gramos: 150 });
    expect(comoPlato(leido.alimento).ingredientes).toEqual(ingredientes);
  });

  test('guardado con los ingredientes rotos: queda aproximado y los totales no cambian', () => {
    const r = almuerzo(hamburguesa, 150);
    const roto = JSON.parse(JSON.stringify({ ...r, alimento: { ...r.alimento, ingredientes: [{ gramos: 3 }] } }));
    const [leido] = leerDiarioGuardado([roto]);
    expect(leido.alimento.origen).toBe('estimado');
    expect(leido.cantidad).toEqual({ modo: 'gramos', gramos: 150 });
    expect(nutrientesRegistro(leido)).toEqual(nutrientesRegistro(r));
  });
});

describe('editar un plato (en la foto y en la hoja del diario)', () => {
  test('cambiar los gramos de un ingrediente: el plato se recalcula; de 1 g a 2 kg', () => {
    const plato = cambiarGramosIngrediente(hamburguesa, 1, 150);
    expect(gramosDeIngredientes(plato)).toEqual([100, 150]);
    expect(nutrientesDe(plato, 250).kcal).toBe(350);
    expect(gramosDeIngredientes(cambiarGramosIngrediente(hamburguesa, 0, 0))).toEqual([1, 50]);
    expect(cambiarGramosIngrediente(hamburguesa, 0, 5000)).toBe(hamburguesa); // pesaría más de 2 kg
    expect(cambiarGramosIngrediente(hamburguesa, 7, 10)).toBe(hamburguesa);
  });

  test('quitar un ingrediente; sin ninguno, el plato se va', () => {
    const sinMedalla = comoPlato(quitarIngredienteDe(hamburguesa, 1)!);
    expect(sinMedalla).toMatchObject({ id: 'plato:1', nombre: 'Hamburguesa con pan', kcal: 200 });
    expect(quitarIngredienteDe(sinMedalla, 0)).toBeNull();
    expect(quitarIngredienteDe(hamburguesa, 5)).toBe(hamburguesa);
    expect(platoConIngredientes(hamburguesa, [])).toBeNull();
  });

  test('agregar un ingrediente: va al final; un plato no puede ser ingrediente de otro', () => {
    const queso = alimento('casera:queso', { kcal: 300, proteinas: 20, carbos: 2, grasas: 24 });
    const conQueso = agregarIngredienteA(hamburguesa, queso, 20);
    expect(conQueso.ingredientes.map((i) => i.alimento.id)).toEqual(['casera:pan', 'estimado:medalla', 'casera:queso']);
    expect(nutrientesDe(conQueso, 170).kcal).toBe(310);
    expect(agregarIngredienteA(hamburguesa, hamburguesa, 100)).toBe(hamburguesa);
    expect(agregarIngredienteA(hamburguesa, queso, 3000)).toBe(hamburguesa); // pesaría más de 2 kg
  });

  test('es aproximado si algún ingrediente lo es', () => {
    expect(tieneIngredientesAproximados(hamburguesa)).toBe(true);
    expect(tieneIngredientesAproximados(comoPlato(quitarIngredienteDe(hamburguesa, 1)!))).toBe(false);
    expect(tieneIngredientesAproximados(medalla)).toBe(false); // no es un plato
  });

  test('corregir un ingrediente aproximado: cambia sus valores y el plato se recalcula, con el mismo peso', () => {
    const valores = { kcal: 250, proteinas: 18, carbos: 0, grasas: 20 };
    const corregido = corregirIngredienteDe(hamburguesa, 'estimado:medalla', valores, FUENTE_CORREGIDA);
    expect(corregido.ingredientes[1]).toEqual({ alimento: { ...medalla, ...valores, fuente: FUENTE_CORREGIDA }, gramos: 50 });
    expect(nutrientesDe(corregido, 150).kcal).toBe(325);
    // sólo lo aproximado: el pan (casero) no se corrige
    expect(corregirIngredienteDe(hamburguesa, 'casera:pan', valores, FUENTE_CORREGIDA)).toBe(hamburguesa);
  });

  test('corregir en el diario llega a los ingredientes de los platos; el peso no cambia', () => {
    const registros = [almuerzo(hamburguesa, 150), almuerzo(medalla, 100, 'r2'), almuerzo(pan, 50, 'r3')];
    const valores = { kcal: 250, proteinas: 18, carbos: 0, grasas: 20 };
    const [plato, sola, otro] = corregirAproximado(registros, 'estimado:medalla', valores);
    expect(comoPlato(plato.alimento).ingredientes[1].alimento).toMatchObject({ kcal: 250, fuente: FUENTE_CORREGIDA });
    expect(plato.cantidad).toEqual({ modo: 'gramos', gramos: 150 });
    expect(nutrientesRegistro(plato).kcal).toBe(325);
    expect(sola.alimento).toMatchObject({ kcal: 250, fuente: FUENTE_CORREGIDA });
    expect(otro).toBe(registros[2]);
    // un plato sin ese ingrediente queda igual
    expect(corregirAproximado(registros, 'estimado:otra', valores)[0]).toBe(registros[0]);
  });
});

describe('cambios sin guardar en la hoja del plato', () => {
  const queso = alimento('casera:queso');
  test('otros gramos, un ingrediente menos o uno más: hay cambios', () => {
    expect(platoCambiado(hamburguesa, cambiarGramosIngrediente(hamburguesa, 0, 120))).toBe(true);
    expect(platoCambiado(hamburguesa, quitarIngredienteDe(hamburguesa, 1)!)).toBe(true);
    expect(platoCambiado(hamburguesa, agregarIngredienteA(hamburguesa, queso, 20))).toBe(true);
    expect(platoCambiado(hamburguesa, escalarPlato(hamburguesa, 300))).toBe(true);
  });

  test('igual, o sólo con valores corregidos (eso ya se guardó): sin cambios', () => {
    expect(platoCambiado(hamburguesa, hamburguesa)).toBe(false);
    expect(platoCambiado(hamburguesa, crearPlato({ ...hamburguesa, ingredientes: [...ingredientes] }))).toBe(false);
    const valores = { kcal: 250, proteinas: 18, carbos: 0, grasas: 20 };
    expect(platoCambiado(hamburguesa, corregirIngredienteDe(hamburguesa, 'estimado:medalla', valores, FUENTE_CORREGIDA))).toBe(false);
  });

  test('lo que no es un plato nunca pregunta', () => {
    expect(platoCambiado(pan, medalla)).toBe(false);
    expect(platoCambiado(hamburguesa, pan)).toBe(false);
  });
});

describe('el − y + del plato entero (el bug de la tarta en el iPhone)', () => {
  // Tarta de 200 g con gramos "raros", como los que devuelve la IA.
  const tarta = crearPlato({
    id: 'plato:tarta',
    nombre: 'Tarta de jamón y queso',
    fuente: 'Foto',
    ingredientes: [
      { alimento: alimento('casera:tapa', { kcal: 508 }), gramos: 80.3 },
      { alimento: alimento('casera:jamon', { kcal: 145 }), gramos: 40.7 },
      { alimento: alimento('casera:queso', { kcal: 300 }), gramos: 49.9 },
      { alimento: alimento('casera:huevo', { kcal: 147 }), gramos: 29.1 },
    ],
  });
  // Un toque: el paso sobre el total y el plato escalado a eso, como en la foto y en la hoja.
  const tocar = (plato: Plato, sentido: 1 | -1) => {
    const cantidad = pasoCantidad(plato, { modo: 'gramos', gramos: gramosPlato(plato.ingredientes) }, sentido) as Cantidad & { gramos: number };
    return escalarPlato(plato, cantidad.gramos);
  };
  const total = (p: Plato) => gramosPlato(p.ingredientes);
  const conMinimo = (p: Plato) => p.ingredientes.every((i) => i.gramos >= 1);

  test('200 → 195 → 190 → … → 150 con −, y de vuelta a 200 con +, siempre exacto', () => {
    let plato: Plato = tarta;
    const bajando = [];
    for (let k = 0; k < 10; k++) {
      plato = tocar(plato, -1);
      bajando.push(total(plato));
    }
    expect(bajando).toEqual([195, 190, 185, 180, 175, 170, 165, 160, 155, 150]);
    const subiendo = [];
    for (let k = 0; k < 10; k++) {
      plato = tocar(plato, 1);
      subiendo.push(total(plato));
    }
    expect(subiendo).toEqual([155, 160, 165, 170, 175, 180, 185, 190, 195, 200]);
    // después de 20 toques los ingredientes casi no se corren (el redondeo lo absorbe el más grande)
    plato.ingredientes.forEach((i, k) => expect(Math.abs(i.gramos - tarta.ingredientes[k].gramos)).toBeLessThanOrEqual(1));
  });

  test('el paso es de a 5 sobre el total, también desde un número no redondo', () => {
    const raro = escalarPlato(tarta, 192.5);
    expect(total(raro)).toBe(192.5);
    expect(total(tocar(raro, -1))).toBe(190);
    expect(total(tocar(raro, 1))).toBe(195);
  });

  test('al escalar, la suma da exactamente el objetivo: el resto va al ingrediente más grande', () => {
    for (const gramos of [190, 199.9, 123, 77.7, 333.3, 1999]) {
      const p = escalarPlato(tarta, gramos);
      expect(total(p)).toBe(gramos);
      expect(conMinimo(p)).toBe(true);
    }
  });

  test('con 1 g por ingrediente como mínimo, el − baja hasta el mínimo del plato sin trabarse', () => {
    let plato: Plato = tarta;
    const vistos: number[] = [];
    for (let k = 0; k < 60; k++) {
      plato = tocar(plato, -1);
      vistos.push(total(plato));
      expect(conMinimo(plato)).toBe(true);
    }
    // de a 5 hasta 5 g, y después el mínimo: 4 ingredientes de 1 g
    expect(vistos.slice(36, 41)).toEqual([15, 10, 5, 4, 4]);
    expect(plato.ingredientes.map((i) => i.gramos)).toEqual([1, 1, 1, 1]);
    // y vuelve a subir de a 5
    expect([1, 2, 3].map(() => total((plato = tocar(plato, 1))))).toEqual([5, 10, 15]);
  });

  test('con un ingrediente chiquito (una pizca de sal), sigue exacto y sin trabarse', () => {
    const conSal = crearPlato({
      ...tarta,
      ingredientes: [...tarta.ingredientes, { alimento: alimento('casera:sal', { kcal: 0, proteinas: 0, carbos: 0, grasas: 0 }), gramos: 1.2 }],
    });
    let plato: Plato = escalarPlato(conSal, 200);
    for (const esperado of [195, 190, 185, 180]) {
      plato = tocar(plato, -1);
      expect(total(plato)).toBe(esperado);
      expect(conMinimo(plato)).toBe(true);
    }
  });

  test('lo que no es un plato sigue con el paso de siempre (de a 10 arriba de 100 g)', () => {
    expect(pasoCantidad(pan, { modo: 'gramos', gramos: 200 }, -1)).toEqual({ modo: 'gramos', gramos: 190 });
  });
});
