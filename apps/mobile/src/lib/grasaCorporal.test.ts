import {
  ACLARACION_GRASA,
  anotarMedicion,
  borrarMedicion,
  leerCm,
  leerMedicionesGuardadas,
  porcentajeGrasa,
  rangoGrasa,
  textoCm,
  textoRango,
  validarMedidas,
  type MedicionCuerpo,
} from './grasaCorporal';

// La versión original de Hodgdon y Beckett, en pulgadas, para comparar con la de cm.
const PULGADA = 2.54;
const enPulgadasHombre = (altura: number, cuello: number, cintura: number) =>
  86.01 * Math.log10((cintura - cuello) / PULGADA) - 70.041 * Math.log10(altura / PULGADA) + 36.76;
const enPulgadasMujer = (altura: number, cuello: number, cintura: number, cadera: number) =>
  163.205 * Math.log10((cintura + cadera - cuello) / PULGADA) - 97.684 * Math.log10(altura / PULGADA) - 78.387;

describe('fórmula de la Marina de EE. UU. (cm)', () => {
  test('caso de control: hombre, altura 180, cuello 38, cintura 85 → 16,1 % (±0,1)', () => {
    const p = porcentajeGrasa('hombre', 180, { cuelloCm: 38, cinturaCm: 85 });
    expect(Math.abs(p - 16.1)).toBeLessThanOrEqual(0.1);
  });

  test('caso de control: mujer, altura 165, cuello 32, cintura 70, cadera 95 → 24,9 % (±0,1)', () => {
    const p = porcentajeGrasa('mujer', 165, { cuelloCm: 32, cinturaCm: 70, caderaCm: 95 });
    expect(Math.abs(p - 24.9)).toBeLessThanOrEqual(0.1);
  });

  test('hombre de 180 cm, cuello 38, cintura 85: ~16,1 %', () => {
    expect(porcentajeGrasa('hombre', 180, { cuelloCm: 38, cinturaCm: 85 })).toBeCloseTo(16.1, 1);
  });

  test('mujer de 165 cm, cuello 32, cintura 72, cadera 98: ~27,4 %', () => {
    expect(porcentajeGrasa('mujer', 165, { cuelloCm: 32, cinturaCm: 72, caderaCm: 98 })).toBeCloseTo(27.4, 1);
  });

  test('da lo mismo que la versión original en pulgadas (±1 punto)', () => {
    for (const [altura, cuello, cintura] of [
      [170, 36, 80],
      [180, 38, 85],
      [190, 42, 110],
      [165, 35, 95],
    ]) {
      expect(Math.abs(porcentajeGrasa('hombre', altura, { cuelloCm: cuello, cinturaCm: cintura }) - enPulgadasHombre(altura, cuello, cintura))).toBeLessThan(1);
    }
    for (const [altura, cuello, cintura, cadera] of [
      [160, 31, 68, 92],
      [165, 32, 72, 98],
      [175, 34, 90, 112],
    ]) {
      const cm = porcentajeGrasa('mujer', altura, { cuelloCm: cuello, cinturaCm: cintura, caderaCm: cadera });
      expect(Math.abs(cm - enPulgadasMujer(altura, cuello, cintura, cadera))).toBeLessThan(1);
    }
  });

  test('más cintura con el mismo cuello y altura: más grasa estimada', () => {
    const a = porcentajeGrasa('hombre', 175, { cuelloCm: 38, cinturaCm: 85 });
    const b = porcentajeGrasa('hombre', 175, { cuelloCm: 38, cinturaCm: 95 });
    expect(b).toBeGreaterThan(a);
  });
});

describe('resultado como rango, sin etiquetas', () => {
  test('±3 puntos alrededor del estimado redondeado, nunca menos de 2 %', () => {
    expect(rangoGrasa(16.1)).toEqual({ desde: 13, hasta: 19 });
    expect(textoRango(27.6)).toBe('25–31 %');
    expect(rangoGrasa(3.4)).toEqual({ desde: 2, hasta: 6 });
  });

  test('la aclaración', () => {
    expect(ACLARACION_GRASA).toBe('Es una estimación con cinta métrica, no un estudio médico.');
  });
});

describe('medidas', () => {
  test('leer con coma o punto, a un decimal', () => {
    expect(leerCm('38,5')).toBe(38.5);
    expect(leerCm(' 85.27 ')).toBe(85.3);
    expect(leerCm('')).toBeNull();
    expect(leerCm('abc')).toBeNull();
    expect(leerCm('-3')).toBeNull();
    expect(textoCm(85)).toBe('85,0');
  });

  test('válidas: sin errores (en mujeres hace falta la cadera)', () => {
    expect(validarMedidas('hombre', 180, { cuelloCm: 38, cinturaCm: 85 })).toEqual({});
    expect(validarMedidas('mujer', 165, { cuelloCm: 32, cinturaCm: 72, caderaCm: 98 })).toEqual({});
    expect(validarMedidas('mujer', 165, { cuelloCm: 32, cinturaCm: 72 })).toEqual({ caderaCm: 'Escribí la cadera en cm.' });
  });

  test('fuera de rango humano', () => {
    expect(validarMedidas('hombre', 180, { cuelloCm: 380, cinturaCm: 85 })).toEqual({
      cuelloCm: 'Para el cuello, algo entre 20 y 70 cm.',
    });
    expect(validarMedidas('hombre', 180, { cuelloCm: 38, cinturaCm: 8.5 })).toEqual({
      cinturaCm: 'Para la cintura, algo entre 40 y 200 cm.',
    });
    expect(validarMedidas('hombre', 180, {})).toEqual({
      cuelloCm: 'Escribí el cuello en cm.',
      cinturaCm: 'Escribí la cintura en cm.',
    });
  });

  test('cintura menor o igual que el cuello', () => {
    expect(validarMedidas('hombre', 180, { cuelloCm: 45, cinturaCm: 44 })).toEqual({
      cinturaCm: 'La cintura tiene que medir más que el cuello: revisá las dos.',
    });
    expect(validarMedidas('hombre', 180, { cuelloCm: 45, cinturaCm: 45 })).toHaveProperty('cinturaCm');
  });

  test('un resultado que no puede ser', () => {
    // cintura apenas más grande que el cuello: da menos de 2 %
    expect(validarMedidas('hombre', 190, { cuelloCm: 50, cinturaCm: 55 })).toEqual({
      general: 'Con estas medidas no da un resultado posible. Revisalas y medí de nuevo.',
    });
  });
});

describe('guardar', () => {
  const nueva = { dia: '2026-12-04', medido: '2026-12-04T08:00:00.000Z', sexo: 'hombre' as const, alturaCm: 180, cuelloCm: 38, cinturaCm: 85.04 };

  test('con fecha, medidas, altura y resultado; una por día', () => {
    let m = anotarMedicion([], nueva, 'a');
    expect(m).toEqual([{ id: 'a', ...nueva, cinturaCm: 85, porcentaje: 16.1 }]);
    m = anotarMedicion(m, { ...nueva, cinturaCm: 86 }, 'b');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ id: 'a', cinturaCm: 86 });
    m = anotarMedicion(m, { ...nueva, dia: '2026-11-20' }, 'c');
    expect(m.map((x) => x.dia)).toEqual(['2026-11-20', '2026-12-04']);
    expect(borrarMedicion(m, 'c').map((x) => x.id)).toEqual(['a']);
  });

  test('la cadera sólo en mujeres', () => {
    const [h] = anotarMedicion([], { ...nueva, caderaCm: 100 }, 'a');
    expect(h).not.toHaveProperty('caderaCm');
    const [mujer] = anotarMedicion([], { ...nueva, sexo: 'mujer', alturaCm: 165, cuelloCm: 32, cinturaCm: 72, caderaCm: 98 }, 'b');
    expect(mujer).toMatchObject({ caderaCm: 98, porcentaje: 27.4 });
  });

  test('leer lo guardado: descarta lo inválido, una por día', () => {
    const buena: MedicionCuerpo = { id: 'a', ...nueva, cinturaCm: 85, porcentaje: 16.1 };
    const datos = [buena, { ...buena, id: 'x', cuelloCm: 5 }, { ...buena, id: 'y', sexo: 'otro' }, { ...buena, id: 'z', porcentaje: 90 }, null];
    expect(leerMedicionesGuardadas(JSON.parse(JSON.stringify(datos)))).toEqual([buena]);
    expect(leerMedicionesGuardadas('x')).toEqual([]);
  });
});
