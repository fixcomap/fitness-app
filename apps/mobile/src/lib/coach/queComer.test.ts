import { mensajeQueComer } from './queComer';

test('lo que queda y la próxima comida', () => {
  expect(mensajeQueComer({ kcal: 847, proteinas: 60.4, comida: 'cena' })).toBe(
    'Para hoy me quedan unas 850 kcal y 60 g de proteína. ¿Qué podría comer en la cena?',
  );
  expect(mensajeQueComer({ kcal: 1234, proteinas: 35, comida: 'merienda' })).toBe(
    'Para hoy me quedan unas 1.230 kcal y 35 g de proteína. ¿Qué podría comer en la merienda?',
  );
});

test('con la proteína cubierta no la menciona; sin comida que falte, pregunta en general', () => {
  expect(mensajeQueComer({ kcal: 400, proteinas: -5, comida: null })).toBe(
    'Para hoy me quedan unas 400 kcal. ¿Qué podría comer?',
  );
});

test('sin retar', () => {
  expect(mensajeQueComer({ kcal: 300, proteinas: 80, comida: 'cena' })).not.toMatch(/falta|debería|tengo que/i);
});
