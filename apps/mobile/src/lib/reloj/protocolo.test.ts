import type { Rutina } from '../entreno/rutinas';
import type { SesionEnCurso } from '../entreno/tipos';
import { aplicarAccion, esAccionDeSesion, estadoParaReloj, leerAccion, type AccionDeSesion } from './protocolo';

// Martes 15 de diciembre de 2026, 18:00.
const ahora = new Date(2026, 11, 15, 18, 0);

const sesion = (): SesionEnCurso => ({
  id: 's1',
  nombre: 'Pecho',
  inicio: new Date(2026, 11, 15, 17, 30).toISOString(),
  actual: 0,
  ejercicios: [
    {
      ejercicioId: 'press-banca',
      rango: { min: 8, max: 10 },
      series: [
        { kg: '40', reps: '8', repsObjetivo: 8, hecha: false },
        { kg: '', reps: '8', repsObjetivo: 8, hecha: false },
      ],
    },
    {
      ejercicioId: 'flexiones',
      rango: { min: 10, max: 10 },
      series: [{ kg: '', reps: '10', repsObjetivo: 10, hecha: false }],
    },
  ],
  descanso: null,
});

const rutina = (id: string, dias: Rutina['dias'], ejercicios = 2): Rutina => ({
  id,
  nombre: `Rutina ${id}`,
  dias,
  ejercicios: Array.from({ length: ejercicios }, () => ({ ejercicioId: 'press-banca', series: 3, rango: { min: 8, max: 10 } })),
});

const datosDe = (id: string) =>
  id === 'press-banca' ? { nombre: 'Press de banca', equipo: 'barra' as const } : id === 'flexiones' ? { nombre: 'Flexiones', equipo: 'peso-corporal' as const } : undefined;

const conPeso = (i: number) => i === 0;

const aplicar = (s: SesionEnCurso, accion: AccionDeSesion) => aplicarAccion(s, accion, { conPeso, ahora });

describe('estadoParaReloj', () => {
  it('sin sesión: manda las rutinas con ejercicios, la de hoy primero', () => {
    const estado = estadoParaReloj({
      enCurso: null,
      rutinas: [rutina('a', [0]), rutina('vacia', [1], 0), rutina('b', [1])],
      armada: 3,
      datosDe,
      ahora,
    });
    expect(estado.sesion).toBeNull();
    expect(estado.armada).toBe(3);
    expect(estado.enviado).toBe(ahora.getTime());
    expect(estado.rutinas.map((r) => [r.id, r.deHoy])).toEqual([
      ['b', true],
      ['a', false],
    ]);
  });

  it('con sesión: nombres del catálogo, peso y paso por equipo, descanso en ms', () => {
    const fin = new Date(ahora.getTime() + 90_000);
    const estado = estadoParaReloj({
      enCurso: { ...sesion(), descanso: { inicio: ahora.toISOString(), fin: fin.toISOString() } },
      rutinas: [],
      armada: 0,
      datosDe,
      ahora,
    });
    expect(estado.sesion?.ejercicios.map((e) => [e.nombre, e.conPeso, e.pasoKg, e.rango])).toEqual([
      ['Press de banca', true, 2.5, '8–10'],
      ['Flexiones', false, 0, '10'],
    ]);
    expect(estado.sesion?.descanso).toEqual({ inicio: ahora.getTime(), fin: fin.getTime() });
  });

  it('un ejercicio que ya no está en el catálogo no rompe nada', () => {
    const s = sesion();
    s.ejercicios[0].ejercicioId = 'borrado';
    const estado = estadoParaReloj({ enCurso: s, rutinas: [], armada: 0, datosDe, ahora });
    expect(estado.sesion?.ejercicios[0]).toMatchObject({ nombre: 'Ejercicio', conPeso: true, pasoKg: 2.5 });
  });
});

describe('leerAccion', () => {
  it('acepta las acciones conocidas', () => {
    expect(leerAccion('{"tipo":"tildar","sesion":"s1","ejercicio":0,"serie":1}')).toEqual({
      tipo: 'tildar',
      sesion: 's1',
      ejercicio: 0,
      serie: 1,
    });
    expect(leerAccion('{"tipo":"empezarArmada"}')).toEqual({ tipo: 'empezarArmada' });
    expect(leerAccion('{"tipo":"empezarRutina","rutina":"r1"}')).toEqual({ tipo: 'empezarRutina', rutina: 'r1' });
  });

  it.each([
    'no es json',
    'null',
    '{"tipo":"otra"}',
    '{"tipo":"tildar","sesion":"s1","ejercicio":"0","serie":1}',
    '{"tipo":"ajustar","sesion":"s1","ejercicio":0,"serie":0,"campo":"kcal","delta":1}',
    '{"tipo":"ajustar","sesion":"s1","ejercicio":0,"serie":0,"campo":"kg","delta":1000}',
    '{"tipo":"descanso","sesion":"s1","deltaS":1.5}',
    '{"tipo":"terminar"}',
  ])('rechaza %s', (texto) => {
    expect(leerAccion(texto)).toBeNull();
  });

  it('distingue las acciones de la sesión de las de empezar', () => {
    expect(esAccionDeSesion({ tipo: 'terminar', sesion: 's1' })).toBe(true);
    expect(esAccionDeSesion({ tipo: 'empezarArmada' })).toBe(false);
  });
});

describe('aplicarAccion', () => {
  it('tildar una serie válida arranca el descanso', () => {
    const s = aplicar(sesion(), { tipo: 'tildar', sesion: 's1', ejercicio: 0, serie: 0 });
    expect(s.ejercicios[0].series[0].hecha).toBe(true);
    expect(s.descanso).not.toBeNull();
  });

  it('no tilda una serie con peso sin kg', () => {
    const s = aplicar(sesion(), { tipo: 'tildar', sesion: 's1', ejercicio: 0, serie: 1 });
    expect(s.ejercicios[0].series[1].hecha).toBe(false);
  });

  it('ignora las acciones de otra sesión', () => {
    const original = sesion();
    expect(aplicar(original, { tipo: 'tildar', sesion: 'vieja', ejercicio: 0, serie: 0 })).toBe(original);
  });

  it('ajusta kg con el formato del celu y sin pasar los límites', () => {
    let s = aplicar(sesion(), { tipo: 'ajustar', sesion: 's1', ejercicio: 0, serie: 0, campo: 'kg', delta: 2.5 });
    expect(s.ejercicios[0].series[0].kg).toBe('42,5');
    s = aplicar(sesion(), { tipo: 'ajustar', sesion: 's1', ejercicio: 0, serie: 1, campo: 'kg', delta: -2.5 });
    expect(s.ejercicios[0].series[1].kg).toBe('0');
  });

  it('no pone kg en un ejercicio sin peso', () => {
    const original = sesion();
    expect(aplicar(original, { tipo: 'ajustar', sesion: 's1', ejercicio: 1, serie: 0, campo: 'kg', delta: 2.5 })).toBe(original);
  });

  it('ajusta reps entre 1 y el máximo', () => {
    let s = aplicar(sesion(), { tipo: 'ajustar', sesion: 's1', ejercicio: 1, serie: 0, campo: 'reps', delta: 1 });
    expect(s.ejercicios[1].series[0].reps).toBe('11');
    s = aplicar(sesion(), { tipo: 'ajustar', sesion: 's1', ejercicio: 1, serie: 0, campo: 'reps', delta: -20 });
    expect(s.ejercicios[1].series[0].reps).toBe('1');
  });

  it('cambia de ejercicio y maneja el descanso', () => {
    let s = aplicar(sesion(), { tipo: 'ir', sesion: 's1', ejercicio: 1 });
    expect(s.actual).toBe(1);
    s = aplicar(sesion(), { tipo: 'tildar', sesion: 's1', ejercicio: 0, serie: 0 });
    const fin = Date.parse(s.descanso!.fin);
    s = aplicar(s, { tipo: 'descanso', sesion: 's1', deltaS: 15 });
    expect(Date.parse(s.descanso!.fin)).toBe(fin + 15_000);
    s = aplicar(s, { tipo: 'saltarDescanso', sesion: 's1' });
    expect(s.descanso).toBeNull();
  });
});
