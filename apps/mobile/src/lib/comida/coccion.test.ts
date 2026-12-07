import caseras from '../../data/alimentosCaseros.json';
import datos from '../../data/factoresCoccion.json';
import { ALIMENTOS_CASEROS, leerAlimento, PARES_CASEROS, type Alimento } from './alimentos';
import {
  CATEGORIAS_COCCION,
  cantidadAlCambiar,
  categoriaCoccion,
  coccionDe,
  convertirCoccion,
  esConvertido,
  gramosEnOtroEstado,
  otraVersion,
} from './coccion';
import { nutrientesCantidad } from './porciones';

const casera = (id: string) => ALIMENTOS_CASEROS.find((c) => c.id === `casera:${id}`)!;
const alimento = (nombre: string, extra: Partial<Alimento> = {}): Alimento => ({
  id: `propio:${nombre}`,
  nombre,
  origen: 'propio',
  marca: null,
  codigo: null,
  imagen: null,
  kcal: 100,
  proteinas: 10,
  carbos: 10,
  grasas: 2,
  porciones: [],
  fuente: '',
  ...extra,
});
const categoria = (nombre: string, extra?: Partial<Alimento>) => categoriaCoccion(alimento(nombre, extra))?.id ?? null;

describe('factores de cocción', () => {
  test('cada categoría cita su par crudo/cocido de USDA y su factor cambia más de 15 %', () => {
    expect(datos.fuente).toMatch(/USDA FoodData Central/);
    for (const c of datos.categorias) {
      expect(Number.isInteger(c.fdcCrudo) && Number.isInteger(c.fdcCocido)).toBe(true);
      expect(c.calculo).not.toBe('');
      if (c.factor === null) continue;
      if (c.efecto === 'gana') expect(c.factor).toBeGreaterThan(1.15);
      // la acelga hervida pierde menos (91 %), pero va con las verduras de hoja
      else expect(c.factor).toBeLessThan(c.id === 'acelga' ? 0.95 : 0.85);
    }
  });

  test('los factores salen de los valores de USDA de cada par (sólidos o proteína)', () => {
    // arroz: sólidos 88,4 % crudo y 31,6 % cocido; pollo: proteína 22,5 crudo y 31 cocido
    expect(CATEGORIAS_COCCION.find((c) => c.id === 'arroz')!.factor).toBeCloseTo(88.4 / 31.6, 1);
    expect(CATEGORIAS_COCCION.find((c) => c.id === 'pollo')!.factor).toBeCloseTo(22.5 / 31, 2);
    // y las caseras de esos pares tienen los mismos valores
    expect(casera('arroz-crudo').proteinas / casera('arroz').proteinas).toBeCloseTo(2.6, 1);
  });
});

describe('qué alimentos cambian mucho al cocinarse', () => {
  test('por cómo empieza el nombre, no con una lista fija', () => {
    expect(categoria('Arroz integral')).toBe('arroz');
    expect(categoria('Fideos tirabuzón')).toBe('fideos');
    expect(categoria('Tallarines al huevo')).toBe('fideos');
    expect(categoria('Polenta instantánea')).toBe('polenta');
    expect(categoria('Avena arrollada')).toBe('avena');
    expect(categoria('Quinoa roja')).toBe('quinoa');
    expect(categoria('Cuscús')).toBe('cuscus');
    expect(categoria('Lentejas')).toBe('lentejas');
    expect(categoria('Porotos negros')).toBe('legumbres');
    expect(categoria('Muslo de pollo')).toBe('pollo');
    expect(categoria('Pollo al horno, con piel')).toBe('pollo');
    expect(categoria('Lomo de cerdo')).toBe('carnes');
    expect(categoria('Salmón rosado')).toBe('pescados');
    expect(categoria('Langostinos')).toBe('mariscos');
    expect(categoria('Calamar')).toBe('mariscos');
    expect(categoria('Acelga')).toBe('acelga');
    expect(categoria('Espinaca congelada')).toBe('espinaca');
    expect(categoria('Champiñones')).toBe('hongos');
  });

  test('sin aviso: cambian poco o ya son una preparación', () => {
    for (const nombre of [
      'Milanesa de pollo',
      'Papa hervida',
      'Huevo duro',
      'Banana',
      'Pan francés',
      'Yogur natural entero',
      'Galletitas de agua',
      'Gaseosa cola',
      'Fideos con tuco',
      'Arroz con leche',
      'Guiso de lentejas',
      'Atún al natural',
      'Filet de merluza rebozado',
      'Hamburguesa con pan',
      'Pasta de maní',
      'Medallón de pollo',
    ]) {
      expect([nombre, categoria(nombre)]).toEqual([nombre, null]);
    }
    for (const id of ['milanesa-carne-frita', 'papa-hervida', 'huevo-duro', 'banana', 'pan-frances', 'leche-entera', 'galletitas-agua']) {
      expect(coccionDe(casera(id))).toBeNull();
    }
  });

  test('las caseras que cambian dicen si son crudas o cocidas', () => {
    for (const a of ALIMENTOS_CASEROS) {
      if (categoriaCoccion(a)) expect([a.nombre, a.estado]).toEqual([a.nombre, expect.stringMatching(/^(crudo|cocido)$/)]);
    }
    expect(coccionDe(casera('arroz'))?.estado).toBe('cocido');
    expect(coccionDe(casera('avena'))?.estado).toBe('crudo');
  });

  test('en los demás, el estado sale del nombre; un envasado sin decirlo es en crudo', () => {
    expect(coccionDe(alimento('Arroz yamaní cocido'))?.estado).toBe('cocido');
    expect(coccionDe(alimento('Pechuga grillada'))?.estado).toBe('cocido');
    expect(coccionDe(alimento('Fideos secos'))?.estado).toBe('crudo');
    expect(coccionDe(alimento('Arroz yamaní'))?.estado).toBeNull();
    const paquete = alimento('Fideos spaghetti', { origen: 'envasado', marca: 'Lucchetti' });
    expect(coccionDe(paquete)).toMatchObject({ estado: 'crudo', etiquetaEnCrudo: true });
    // la etiqueta en crudo sólo en los que ganan peso
    expect(coccionDe(alimento('Hamburguesas de carne', { origen: 'envasado' }))?.etiquetaEnCrudo).toBe(false);
  });

  test('en los mariscos, el consejo de los congelados', () => {
    expect(coccionDe(casera('camarones-crudos'))?.consejoCongelados).toBe(true);
    expect(coccionDe(casera('merluza-cruda'))?.consejoCongelados).toBe(false);
  });
});

describe('caseros crudos y cocidos', () => {
  test('cada par apunta a uno que existe, que apunta de vuelta y está en el otro estado', () => {
    expect(PARES_CASEROS.size).toBeGreaterThanOrEqual(28);
    for (const [id, par] of PARES_CASEROS) {
      expect(PARES_CASEROS.get(par)).toBe(id);
      const a = ALIMENTOS_CASEROS.find((c) => c.id === id)!;
      const b = ALIMENTOS_CASEROS.find((c) => c.id === par)!;
      expect(a.estado && b.estado && a.estado !== b.estado).toBe(true);
    }
  });

  test('están los que faltaban', () => {
    for (const id of ['arroz-crudo', 'fideos-secos', 'camarones-crudos', 'camarones-cocidos', 'lentejas-secas', 'pechuga-cruda']) {
      expect(casera(id)).toBeDefined();
    }
    expect(caseras.find((c) => c.id === 'camarones-crudos')?.fuente.alimentos[0].fdcId).toBe(175179);
  });

  test('pasan la validación de lo guardado con su estado', () => {
    expect(leerAlimento(casera('arroz-crudo'))?.estado).toBe('crudo');
    expect(leerAlimento({ ...casera('arroz-crudo'), estado: 'tibio' })?.estado).toBeUndefined();
  });
});

describe('¿Lo pesaste crudo o cocido? Cambiar', () => {
  test('si está la otra versión en la base, usa esa', () => {
    expect(otraVersion(casera('arroz'))).toEqual({ alimento: casera('arroz-crudo'), estimado: false });
    expect(otraVersion(casera('camarones-cocidos'))?.alimento).toBe(casera('camarones-crudos'));
    expect(otraVersion(casera('espinaca'))?.alimento).toBe(casera('espinaca-cruda'));
  });

  test('si no, convierte con el factor: lo que pesaste queda igual y se marca estimado', () => {
    const bife = casera('bife'); // cocido, sin crudo en la base
    const otra = otraVersion(bife)!;
    expect(otra.estimado).toBe(true);
    expect(otra.alimento).toMatchObject({
      id: 'casera:bife~crudo',
      nombre: 'Bife a la plancha (pesado crudo)',
      origen: 'estimado',
      estado: 'crudo',
      porciones: [],
    });
    expect(esConvertido(otra.alimento)).toBe(true);
    // 300 g de bife crudo son ~200 g cocido: mismas kcal
    const crudo = nutrientesCantidad(otra.alimento, { modo: 'gramos', gramos: 300 }).kcal;
    const cocido = nutrientesCantidad(bife, { modo: 'gramos', gramos: 300 * 0.67 }).kcal;
    expect(Math.abs(crudo - cocido)).toBeLessThanOrEqual(2);
    expect(otra.alimento.fuente).toMatch(/factor de cocción de USDA \(cocido = crudo × 0,67\)/);
    expect(leerAlimento(otra.alimento)).toEqual(otra.alimento);
  });

  test('80 g de arroz crudo ≈ 224 g cocido', () => {
    const arroz = alimento('Arroz yamaní cocido', { kcal: 130, proteinas: 2.7, carbos: 28.2, grasas: 0.3 });
    const crudo = otraVersion(arroz)!.alimento;
    expect(crudo.kcal).toBe(364);
    expect(gramosEnOtroEstado(80, 'crudo', 2.8)).toBeCloseTo(224);
    expect(gramosEnOtroEstado(224, 'cocido', 2.8)).toBeCloseTo(80);
    // y volver no encadena sufijos
    const deVuelta = otraVersion(crudo)!.alimento;
    expect(deVuelta).toMatchObject({ id: 'propio:Arroz yamaní cocido~cocido', nombre: 'Arroz yamaní cocido (pesado cocido)' });
    expect(deVuelta.kcal).toBeCloseTo(130, 0);
  });

  test('no hay cómo cambiar sin estado ni en lo que cambia poco', () => {
    expect(otraVersion(alimento('Arroz yamaní'))).toBeNull();
    expect(otraVersion(casera('banana'))).toBeNull();
  });

  test('hojas y hongos con el rendimiento del manual de USDA (AH-102)', () => {
    expect(datos.fuente).toMatch(/Agriculture Handbook No\. 102/);
    const hongos = otraVersion(alimento('Hongos portobello salteados', { kcal: 30 }))!;
    expect(hongos).toMatchObject({ estimado: true, alimento: { estado: 'crudo', kcal: 20.7 } });
    expect(gramosEnOtroEstado(200, 'crudo', 0.69)).toBeCloseTo(138);
  });

  test('los valores convertidos no pasan los límites de lo guardado', () => {
    const raro = convertirCoccion(alimento('Polenta cocida', { kcal: 400, carbos: 80 }), 'cocido', 5.69);
    expect(raro.kcal).toBe(1000);
    expect(raro.carbos).toBe(100);
  });

  test('al cambiar se mantienen los gramos pesados', () => {
    const arroz = casera('arroz');
    expect(cantidadAlCambiar(arroz, { modo: 'unidades', unidades: 1, porcion: 0 })).toEqual({ modo: 'gramos', gramos: 200 });
    expect(cantidadAlCambiar(arroz, { modo: 'gramos', gramos: 80 })).toEqual({ modo: 'gramos', gramos: 80 });
  });
});
