import { esSinTaccSeguro, motivoSinTacc } from './reglaSinTacc';

describe('regla Sin TACC: solo con la etiqueta de Open Food Facts, y si la ficha no se contradice', () => {
  test('con la etiqueta "No gluten" o "Sin TACC", sí', () => {
    expect(esSinTaccSeguro({ labels: ['en:no-gluten'] })).toBe(true);
    expect(esSinTaccSeguro({ labels: ['en:vegan', 'es:sin-tacc'], allergens: ['en:milk'], traces: ['en:nuts'] })).toBe(true);
  });

  test('sin etiqueta no se deduce nada (ni de los ingredientes ni de los alérgenos)', () => {
    expect(motivoSinTacc({})).toBe('sin-etiqueta');
    expect(motivoSinTacc({ labels: ['en:vegan'], allergens: [] })).toBe('sin-etiqueta');
    expect(motivoSinTacc({ labels: 'en:no-gluten' })).toBe('sin-etiqueta'); // no es una lista
  });

  test('si dice gluten entre los alérgenos o las trazas, no es seguro: no se marca', () => {
    expect(motivoSinTacc({ labels: ['en:no-gluten'], allergens: ['en:gluten'] })).toBe('contradice-alergenos');
    expect(motivoSinTacc({ labels: ['es:sin-tacc'], traces: ['en:gluten', 'en:soybeans'] })).toBe('contradice-trazas');
  });
});
