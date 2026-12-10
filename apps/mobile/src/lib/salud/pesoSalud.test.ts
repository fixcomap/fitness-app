import { editarPeso, type RegistroPeso } from '../peso';
import {
  AYUDA_PESO_APPLE_SALUD,
  cambiosParaSalud,
  combinarPesosDeSalud,
  conIdExterno,
  leerDescartados,
  MAXIMO_DESCARTADOS,
  sumarDescartados,
  type MuestraPeso,
} from './pesoSalud';

const diaDe = (iso: string) => iso.slice(0, 10);
let n = 0;
const nuevoId = () => `nuevo-${++n}`;
beforeEach(() => {
  n = 0;
});

const app = (dia: string, kg: number, extra: Partial<RegistroPeso> = {}): RegistroPeso => ({
  id: `app-${dia}`,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  kg,
  origen: 'app',
  ...extra,
});
const deSalud = (uuid: string, medido: string, kg: number, deLaApp = false): MuestraPeso => ({
  uuid,
  medido,
  kg,
  deLaApp,
});

describe('traer los pesos de Apple Salud', () => {
  test('los de otras apps entran con origen apple-health y su id en Salud', () => {
    const r = combinarPesosDeSalud([], [deSalud('u1', '2026-12-01T07:30:00.000Z', 80.04)], [], diaDe, nuevoId);
    expect(r).toEqual([
      { id: 'nuevo-1', dia: '2026-12-01', medido: '2026-12-01T07:30:00.000Z', kg: 80, origen: 'apple-health', idExterno: 'u1' },
    ]);
  });

  test('los que escribió esta app no entran (ya están)', () => {
    const muestras = [deSalud('mio', '2026-12-01T07:30:00.000Z', 80, true)];
    expect(combinarPesosDeSalud([], muestras, [], diaDe, nuevoId)).toEqual([]);
  });

  test('sin duplicados: traerlos de nuevo no cambia nada (mismo arreglo)', () => {
    const muestras = [deSalud('u1', '2026-12-01T07:30:00.000Z', 80), deSalud('u2', '2026-12-02T07:30:00.000Z', 79.8)];
    const una = combinarPesosDeSalud([], muestras, [], diaDe, nuevoId);
    expect(una).toHaveLength(2);
    expect(combinarPesosDeSalud(una, muestras, [], diaDe, nuevoId)).toBe(una);
  });

  test('si ese día hay un peso del usuario, gana el suyo', () => {
    const mio = app('2026-12-01', 81);
    const r = combinarPesosDeSalud([mio], [deSalud('u1', '2026-12-01T07:30:00.000Z', 80)], [], diaDe, nuevoId);
    expect(r).toEqual([mio]);
  });

  test('uno por día: de varias pesadas de Salud el mismo día, la última', () => {
    const muestras = [deSalud('temprano', '2026-12-01T07:00:00.000Z', 80.4), deSalud('tarde', '2026-12-01T20:00:00.000Z', 81.2)];
    const r = combinarPesosDeSalud([], muestras, [], diaDe, nuevoId);
    expect(r).toMatchObject([{ dia: '2026-12-01', kg: 81.2, idExterno: 'tarde' }]);
  });

  test('si en Salud cambió el peso de ese día, se actualiza el importado (mismo id en la app)', () => {
    const antes = combinarPesosDeSalud([], [deSalud('u1', '2026-12-01T07:00:00.000Z', 80)], [], diaDe, nuevoId);
    const despues = combinarPesosDeSalud(antes, [deSalud('u2', '2026-12-01T09:00:00.000Z', 79.5)], [], diaDe, nuevoId);
    expect(despues).toEqual([{ ...antes[0], medido: '2026-12-01T09:00:00.000Z', kg: 79.5, idExterno: 'u2' }]);
  });

  test('los descartados y los pesos imposibles no entran', () => {
    const muestras = [
      deSalud('borrado', '2026-12-01T07:00:00.000Z', 80),
      deSalud('raro', '2026-12-02T07:00:00.000Z', 900),
      deSalud('sin-fecha', 'nada', 80),
    ];
    expect(combinarPesosDeSalud([], muestras, ['borrado'], diaDe, nuevoId)).toEqual([]);
  });
});

describe('mandar a Apple Salud lo que cambia en la app', () => {
  test('un peso anotado se escribe', () => {
    const nuevo = app('2026-12-03', 80);
    expect(cambiosParaSalud([], [nuevo])).toEqual({ escribir: [nuevo], borrar: [], descartar: [] });
  });

  test('editado: se borra el de antes en Salud y se escribe el nuevo', () => {
    const antes = app('2026-12-03', 80, { idExterno: 'u-viejo' });
    const despues = editarPeso([antes], antes.id, 79.5);
    expect(cambiosParaSalud([antes], despues)).toEqual({ escribir: despues, borrar: ['u-viejo'], descartar: [] });
  });

  test('borrado en la app: se borra también en Salud', () => {
    const antes = app('2026-12-03', 80, { idExterno: 'u1' });
    expect(cambiosParaSalud([antes], [])).toEqual({ escribir: [], borrar: ['u1'], descartar: [] });
  });

  test('guardar el id que dio Salud no vuelve a escribir nada', () => {
    const escrito = app('2026-12-03', 80);
    const conId = conIdExterno([escrito], escrito, 'u1');
    expect(conId).toEqual([{ ...escrito, idExterno: 'u1' }]);
    expect(cambiosParaSalud([escrito], conId)).toEqual({ escribir: [], borrar: [], descartar: [] });
  });

  test('el id no se guarda si mientras tanto el peso cambió', () => {
    const escrito = app('2026-12-03', 80);
    const cambiado = editarPeso([escrito], escrito.id, 81);
    expect(conIdExterno(cambiado, escrito, 'u1')).toBe(cambiado);
  });

  test('los importados no se escriben ni se borran en Salud (son de otra app): se descartan', () => {
    const importado: RegistroPeso = { ...app('2026-12-01', 80), id: 'imp', origen: 'apple-health', idExterno: 'otra-app' };
    // Traído: nada que hacer.
    expect(cambiosParaSalud([], [importado])).toEqual({ escribir: [], borrar: [], descartar: [] });
    // Borrado en la app: no se toca en Salud, pero no se vuelve a traer.
    expect(cambiosParaSalud([importado], [])).toEqual({ escribir: [], borrar: [], descartar: ['otra-app'] });
  });

  test('un importado que el usuario corrige pasa a ser suyo: se escribe y el de la otra app se descarta', () => {
    const importado: RegistroPeso = { ...app('2026-12-01', 80), id: 'imp', origen: 'apple-health', idExterno: 'otra-app' };
    const corregido = editarPeso([importado], 'imp', 79);
    expect(corregido[0]).toEqual({ id: 'imp', dia: '2026-12-01', medido: importado.medido, kg: 79, origen: 'app' });
    expect(cambiosParaSalud([importado], corregido)).toEqual({ escribir: corregido, borrar: [], descartar: ['otra-app'] });
  });
});

describe('los ids descartados', () => {
  test('sin repetir y con tope', () => {
    expect(sumarDescartados(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    const muchos = Array.from({ length: MAXIMO_DESCARTADOS }, (_, i) => `u${i}`);
    expect(sumarDescartados(muchos, ['ultimo'])).toHaveLength(MAXIMO_DESCARTADOS);
    expect(sumarDescartados(muchos, ['ultimo']).at(-1)).toBe('ultimo');
    expect(leerDescartados(['a', 3, '', null, 'b'])).toEqual(['a', 'b']);
    expect(leerDescartados('basura')).toEqual([]);
  });
});

test('el interruptor avisa que los pesos de Salud se usan en el chat del coach, que se procesa con IA', () => {
  expect(AYUDA_PESO_APPLE_SALUD).toMatch(/pesos de Salud se usan en el chat del coach, que se procesa con IA/);
  expect(AYUDA_PESO_APPLE_SALUD).toMatch(/no se borra nada en Salud/);
});
