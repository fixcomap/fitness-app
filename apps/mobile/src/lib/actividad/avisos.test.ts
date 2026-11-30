import { avisoPara } from './avisos';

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
});

test('iOS sigue con los textos del sensor de movimiento', () => {
  expect(avisoPara('sin-preguntar', 'ios')?.texto).not.toContain('Health Connect');
  expect(avisoPara('denegado', 'ios')?.texto).toContain('Movimiento y forma física');
  expect(avisoPara('no-disponible', 'ios')?.texto).toContain('podómetro');
});
