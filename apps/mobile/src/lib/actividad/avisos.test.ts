import { avisoPara, NOMBRE_APPLE_SALUD } from './avisos';

test('activa o cargando: no hay aviso', () => {
  expect(avisoPara('activa', 'ios')).toBeNull();
  expect(avisoPara('cargando', 'ios')).toBeNull();
});

test('sin preguntar: explica para qué es y ofrece permitir', () => {
  const aviso = avisoPara('sin-preguntar', 'ios');
  expect(aviso?.texto).toContain('sensor de movimiento');
  expect(aviso?.boton?.accion).toBe('permitir');
});

test('denegado: explica cómo activarlo y lleva a Ajustes', () => {
  const aviso = avisoPara('denegado', 'ios');
  expect(aviso?.texto).toContain('Ajustes');
  expect(aviso?.texto).toContain('a mano');
  expect(aviso?.boton?.accion).toBe('ajustes');
});

test('no disponible en Android: avisa que se usan cargas manuales, sin botón', () => {
  const aviso = avisoPara('no-disponible', 'android');
  expect(aviso?.texto).toContain('Android');
  expect(aviso?.texto).toContain('a mano');
  expect(aviso?.boton).toBeUndefined();
});

describe('Android con Health Connect', () => {
  test('sin preguntar: explica que lee sólo los pasos de Health Connect y ofrece permitir', () => {
    const aviso = avisoPara('sin-preguntar', 'android');
    expect(aviso?.texto).toContain('Health Connect');
    expect(aviso?.texto).toContain('Solo pedimos los pasos');
    expect(aviso?.texto).toContain('coach');
    expect(aviso?.texto).not.toContain('sensor de movimiento');
    expect(aviso?.boton?.accion).toBe('permitir');
  });

  test('denegado: lleva a Health Connect, no a los Ajustes de iOS', () => {
    const aviso = avisoPara('denegado', 'android');
    expect(aviso?.titulo).toContain('Health Connect');
    expect(aviso?.texto).toContain('a mano');
    expect(aviso?.texto).not.toContain('Privacidad y seguridad');
    expect(aviso?.boton).toEqual({ texto: 'Abrir Health Connect', accion: 'ajustes' });
  });

  test('no disponible: pide instalar o actualizar Health Connect', () => {
    const aviso = avisoPara('no-disponible', 'android');
    expect(aviso?.texto).toContain('Health Connect');
    expect(aviso?.texto).toContain('Play Store');
  });

  test('no disponible: dice que además hace falta una app que cuente los pasos y los guarde en Health Connect', () => {
    const texto = avisoPara('no-disponible', 'android')?.texto ?? '';
    expect(texto).toContain('una app que cuente tus pasos y los guarde ahí');
    expect(texto).toContain('por ejemplo Google Fit');
    expect(texto).toContain('a mano');
    // En iPhone no aplica.
    expect(avisoPara('no-disponible', 'ios')?.texto).not.toContain('Google Fit');
    expect(avisoPara('no-disponible', 'ios', NOMBRE_APPLE_SALUD)?.texto).not.toContain('Google Fit');
  });
});

test('iOS sigue con los textos del sensor de movimiento', () => {
  expect(avisoPara('sin-preguntar', 'ios')?.texto).not.toContain('Health Connect');
  expect(avisoPara('denegado', 'ios')?.texto).toContain('Movimiento y forma física');
  expect(avisoPara('no-disponible', 'ios')?.texto).toContain('podómetro');
});

describe('iOS con Apple Salud', () => {
  const salud = (estado: Parameters<typeof avisoPara>[0]) => avisoPara(estado, 'ios', NOMBRE_APPLE_SALUD);

  test('sin preguntar: explica que lee sólo los pasos de Salud, avisa del coach y ofrece permitir', () => {
    const aviso = salud('sin-preguntar');
    expect(aviso?.texto).toContain('Apple Salud');
    expect(aviso?.texto).toContain('Solo pedimos los pasos');
    expect(aviso?.texto).toContain('coach');
    expect(aviso?.texto).not.toContain('sensor de movimiento');
    expect(aviso?.boton?.accion).toBe('permitir');
  });

  test('denegado: lleva a la app Salud, con el camino para activar Pasos', () => {
    const aviso = salud('denegado');
    expect(aviso?.titulo).toContain('Apple Salud');
    expect(aviso?.texto).toContain('Apps');
    expect(aviso?.texto).toContain('a mano');
    expect(aviso?.texto).not.toContain('Movimiento y forma física');
    expect(aviso?.boton).toEqual({ texto: 'Abrir Salud', accion: 'ajustes' });
  });

  test('activa o cargando: no hay aviso; no disponible: cargas manuales, sin botón', () => {
    expect(salud('activa')).toBeNull();
    expect(salud('cargando')).toBeNull();
    expect(salud('no-disponible')?.boton).toBeUndefined();
  });

  test('con el podómetro (Expo Go, simulador) quedan los textos del sensor de movimiento', () => {
    expect(avisoPara('sin-preguntar', 'ios', 'Podómetro')?.texto).toContain('sensor de movimiento');
    expect(avisoPara('denegado', 'ios', 'Podómetro')?.texto).toContain('Movimiento y forma física');
  });

  test('en Android el nombre no cambia nada: sigue Health Connect', () => {
    expect(avisoPara('sin-preguntar', 'android', NOMBRE_APPLE_SALUD)?.texto).toContain('Health Connect');
  });
});
