import {
  agregarToma,
  borrarToma,
  leerAguaGuardada,
  objetivoAgua,
  objetivoAguaDe,
  progresoAgua,
  textoLitros,
  textoMl,
  tomasDelDia,
  totalDelDia,
  validarMetaAgua,
  type TomaAgua,
} from './agua';

const toma = (id: string, dia: string, ml: number, hora = '08:00', origen: TomaAgua['origen'] = 'app'): TomaAgua => ({
  id,
  dia,
  ml,
  creado: `${dia}T${hora}:00.000Z`,
  origen,
});

describe('objetivo según el peso', () => {
  test('35 ml por kg, redondeado al vaso (250 ml)', () => {
    expect(objetivoAgua(80)).toBe(2750); // 2.800 → 2.750
    expect(objetivoAgua(70)).toBe(2500); // 2.450 → 2.500
    expect(objetivoAgua(60)).toBe(2000); // 2.100 → 2.000
    expect(objetivoAgua(63.5)).toBe(2250); // 2.222 → 2.250
  });

  test('nunca menos de 1.500 ni más de 4.000 ml', () => {
    expect(objetivoAgua(40)).toBe(1500);
    expect(objetivoAgua(150)).toBe(4000);
  });
});

describe('tomas', () => {
  const hoy = '2026-12-04';

  test('el total del día es la suma de sus tomas', () => {
    let t: TomaAgua[] = [];
    t = agregarToma(t, toma('a', hoy, 250), hoy);
    t = agregarToma(t, toma('b', hoy, 500, '12:00'), hoy);
    t = agregarToma(t, toma('c', '2026-12-03', 250), hoy);
    expect(totalDelDia(t, hoy)).toBe(750);
    expect(totalDelDia(t, '2026-12-03')).toBe(250);
    expect(totalDelDia(t, '2026-12-02')).toBe(0);
  });

  test('en orden de carga (la última es la que se deshace); borrar saca sólo esa', () => {
    const t = [toma('b', hoy, 500, '12:00'), toma('a', hoy, 250, '08:00')];
    expect(tomasDelDia(t, hoy).map((x) => x.id)).toEqual(['a', 'b']);
    expect(tomasDelDia(t, hoy).at(-1)?.ml).toBe(500);
    expect(totalDelDia(borrarToma(t, 'b'), hoy)).toBe(250);
  });

  test('fuera de rango (menos de 50 o más de 5.000 ml) no se anota', () => {
    expect(agregarToma([], toma('a', hoy, 20), hoy)).toEqual([]);
    expect(agregarToma([], toma('a', hoy, 6000), hoy)).toEqual([]);
    expect(agregarToma([], toma('a', hoy, 330.4), hoy)[0].ml).toBe(330);
  });

  test('descarta los días más viejos que lo que se guarda (120)', () => {
    const t = agregarToma([toma('v', '2026-08-06', 250), toma('n', '2026-08-07', 250)], toma('a', hoy, 250), hoy);
    expect(t.map((x) => x.id)).toEqual(['n', 'a']);
  });
});

describe('cómo se muestra', () => {
  test('progreso de 0 a 1, pasarse no suma', () => {
    expect(progresoAgua(1375, 2750)).toBe(0.5);
    expect(progresoAgua(3500, 2750)).toBe(1);
    expect(progresoAgua(0, 2750)).toBe(0);
  });

  test('ml y litros', () => {
    expect(textoMl(1250)).toBe('1.250 ml');
    expect(textoMl(250)).toBe('250 ml');
    expect(textoLitros(2750)).toBe('2,75 L');
    expect(textoLitros(2500)).toBe('2,5 L');
    expect(textoLitros(2000)).toBe('2 L');
  });
});

test('leer lo guardado: descarta lo inválido', () => {
  const buena = toma('a', '2026-12-04', 250, '08:00', 'coach');
  const datos = [buena, { ...buena, id: 'x', ml: 9000 }, { ...buena, id: 'y', dia: 'ayer' }, { ...buena, id: 'z', origen: 'otro' }, null];
  expect(leerAguaGuardada(JSON.parse(JSON.stringify(datos)))).toEqual([buena]);
  expect(leerAguaGuardada('x')).toEqual([]);
});

describe('meta de agua a mano', () => {
  test('sin meta a mano, sigue al peso; con meta a mano, queda fija aunque cambie el peso', () => {
    expect(objetivoAguaDe(80, null)).toBe(2750);
    expect(objetivoAguaDe(70, null)).toBe(2500);
    expect(objetivoAguaDe(80, 3000)).toBe(3000);
    expect(objetivoAguaDe(70, 3000)).toBe(3000);
  });

  test('se redondea a 50 ml, entre 1 y 6 litros', () => {
    expect(validarMetaAgua(2730)).toBe(2750);
    expect(validarMetaAgua(1000)).toBe(1000);
    expect(validarMetaAgua(6000)).toBe(6000);
    expect(validarMetaAgua(900)).toBeNull();
    expect(validarMetaAgua(6100)).toBeNull();
    expect(validarMetaAgua(Number.NaN)).toBeNull();
  });
});
