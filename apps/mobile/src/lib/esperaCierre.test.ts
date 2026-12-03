import { crearEsperaCierre, MAXIMO_ESPERA_MS } from './esperaCierre';

describe('esperar a que un modal termine de cerrarse', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('en iOS, lo que sigue se hace recién cuando el modal termina de cerrarse', () => {
    const espera = crearEsperaCierre(true);
    const accion = jest.fn();
    espera.despues(accion);
    expect(accion).not.toHaveBeenCalled();
    espera.cerrado();
    expect(accion).toHaveBeenCalledTimes(1);
    // una sola vez: ni otro aviso de cierre ni el reloj lo repiten
    espera.cerrado();
    jest.advanceTimersByTime(MAXIMO_ESPERA_MS * 2);
    expect(accion).toHaveBeenCalledTimes(1);
  });

  test('en Android, al toque', () => {
    const accion = jest.fn();
    crearEsperaCierre(false).despues(accion);
    expect(accion).toHaveBeenCalledTimes(1);
  });

  test('si el aviso de cierre no llega, se hace igual pasado el máximo: nunca se pierde', () => {
    const espera = crearEsperaCierre(true);
    const accion = jest.fn();
    espera.despues(accion);
    jest.advanceTimersByTime(MAXIMO_ESPERA_MS - 1);
    expect(accion).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(accion).toHaveBeenCalledTimes(1);
  });

  test('un cierre sin nada pendiente no hace nada; lo nuevo reemplaza a lo pendiente', () => {
    const espera = crearEsperaCierre(true);
    espera.cerrado();
    const vieja = jest.fn();
    const nueva = jest.fn();
    espera.despues(vieja);
    espera.despues(nueva);
    espera.cerrado();
    expect(vieja).not.toHaveBeenCalled();
    expect(nueva).toHaveBeenCalledTimes(1);
  });
});
