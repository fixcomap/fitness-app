import { diaTrasGesto, tomarGestoDia } from './gestoDia';

describe('tomarGestoDia', () => {
  const ancho = 390;

  test('un gesto claramente horizontal desde el medio', () => {
    expect(tomarGestoDia(200, ancho, 40, 5)).toBe(true);
    expect(tomarGestoDia(200, ancho, -40, -10)).toBe(true);
  });

  test('ignora los que empiezan a menos de 30 px de un borde (el "atrás" del sistema)', () => {
    expect(tomarGestoDia(29, ancho, 80, 0)).toBe(false);
    expect(tomarGestoDia(ancho - 29, ancho, -80, 0)).toBe(false);
    expect(tomarGestoDia(30, ancho, 80, 0)).toBe(true);
    expect(tomarGestoDia(ancho - 30, ancho, -80, 0)).toBe(true);
  });

  test('no choca con el scroll vertical: diagonal o vertical no se toma', () => {
    expect(tomarGestoDia(200, ancho, 40, 25)).toBe(false);
    expect(tomarGestoDia(200, ancho, 5, 60)).toBe(false);
  });

  test('un movimiento chico todavía no (puede ser un toque)', () => {
    expect(tomarGestoDia(200, ancho, 20, 0)).toBe(false);
  });
});

describe('diaTrasGesto', () => {
  const hoy = '2026-11-30';

  test('a la derecha, el día anterior', () => {
    expect(diaTrasGesto(hoy, hoy, 80, 0.1)).toBe('2026-11-29');
    expect(diaTrasGesto('2026-12-01', '2026-12-05', 80, 0)).toBe('2026-11-30');
  });

  test('a la izquierda, el siguiente, sin pasar de hoy', () => {
    expect(diaTrasGesto('2026-11-28', hoy, -80, 0)).toBe('2026-11-29');
    expect(diaTrasGesto(hoy, hoy, -200, -2)).toBe(hoy);
  });

  test('corto y lento no cambia; corto y rápido sí', () => {
    expect(diaTrasGesto('2026-11-28', hoy, 40, 0.2)).toBe('2026-11-28');
    expect(diaTrasGesto('2026-11-28', hoy, 40, 0.8)).toBe('2026-11-27');
    expect(diaTrasGesto('2026-11-28', hoy, -40, -0.8)).toBe('2026-11-29');
  });

  test('la velocidad en contra del desplazamiento no cuenta', () => {
    expect(diaTrasGesto('2026-11-28', hoy, 30, -1)).toBe('2026-11-28');
  });
});
