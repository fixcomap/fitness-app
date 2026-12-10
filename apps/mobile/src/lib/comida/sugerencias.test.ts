import { ALIMENTOS_CASEROS, type Alimento } from './alimentos';
import { macroQueFalta, sugerirPara } from './sugerencias';

const casero = (id: string) => ALIMENTOS_CASEROS.find((a) => a.id === id)!;
const alimento = (id: string, por100: { kcal: number; proteinas: number; carbos: number; grasas: number }, extra: Partial<Alimento> = {}): Alimento => ({
  id,
  nombre: id,
  origen: 'propio',
  marca: null,
  codigo: null,
  imagen: null,
  porciones: [],
  fuente: 'test',
  ...por100,
  ...extra,
});

describe('qué macro falta', () => {
  const macros = (proteinas: number, carbos: number) => ({
    proteinas: { actual: proteinas, meta: 140 },
    carbos: { actual: carbos, meta: 250 },
  });

  test('el que más falta en proporción a su meta', () => {
    expect(macroQueFalta(macros(60, 200), 800)).toEqual({ macro: 'proteinas', falta: 80 });
    expect(macroQueFalta(macros(130, 50), 800)).toEqual({ macro: 'carbos', falta: 200 });
  });

  test('si falta poco, o quedan menos de 100 kcal, no sugiere', () => {
    expect(macroQueFalta(macros(130, 220), 800)).toBeNull(); // faltan 10 g de proteína y 30 de carbos
    expect(macroQueFalta(macros(60, 200), 90)).toBeNull();
  });
});

describe('sugerencias', () => {
  const caseros = ALIMENTOS_CASEROS;

  test('proteína: alimentos proteicos que entran en lo que queda', () => {
    const s = sugerirPara('proteinas', 600, { favoritos: [], recientes: [], caseros });
    expect(s).toHaveLength(3);
    for (const x of s) {
      expect(x.kcal).toBeLessThanOrEqual(600);
      expect((x.gramosMacro * 4) / x.kcal).toBeGreaterThanOrEqual(0.25);
    }
    expect(s.map((x) => x.alimento.id)).toContain(casero('casera:atun-agua').id);
  });

  test('nada que se pase de las kcal que quedan', () => {
    const s = sugerirPara('proteinas', 200, { favoritos: [], recientes: [], caseros });
    expect(s.every((x) => x.kcal <= 200)).toBe(true);
  });

  test('primero lo que el usuario ya come (favoritos, después recientes), sin repetir', () => {
    const yogur = alimento('propio:yogur-proteico', { kcal: 70, proteinas: 10, carbos: 4, grasas: 1 }, {
      porciones: [{ nombre: 'pote', plural: 'potes', gramos: 170, estimada: false }],
    });
    const atun = casero('casera:atun-agua');
    const s = sugerirPara('proteinas', 600, { favoritos: [yogur], recientes: [atun, yogur], caseros });
    expect(s.map((x) => x.alimento.id).slice(0, 2)).toEqual(['propio:yogur-proteico', 'casera:atun-agua']);
    expect(new Set(s.map((x) => x.alimento.id)).size).toBe(s.length);
    expect(s[0]).toMatchObject({ kcal: 119, gramosMacro: 17, cantidad: { modo: 'unidades', unidades: 1, porcion: 0 } });
  });

  test('no sugiere lo que no es rico en el macro, ni condimentos', () => {
    const galletitas = alimento('propio:galletitas', { kcal: 450, proteinas: 7, carbos: 70, grasas: 16 });
    expect(sugerirPara('proteinas', 600, { favoritos: [galletitas], recientes: [], caseros: [] })).toEqual([]);
    const s = sugerirPara('carbos', 500, { favoritos: [], recientes: [], caseros });
    expect(s.map((x) => x.alimento.nombre).join(' ')).not.toMatch(/miel|aceite|mayonesa/i);
    expect(s.every((x) => x.kcal >= 80)).toBe(true);
  });
});
