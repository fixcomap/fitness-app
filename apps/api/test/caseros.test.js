// Los nombres de las comidas caseras que la API pone en el prompt de la foto.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { CASEROS, TEXTO_CASEROS, caserosParaApi, textoCaseros } = require('../src/ia/caseros');

test('caseros.json está al día con el de la app (si falla: node scripts/sincronizar-caseros.js)', () => {
  const app = require(path.join(__dirname, '../../mobile/src/data/alimentosCaseros.json'));
  assert.deepStrictEqual(CASEROS, caserosParaApi(app));
});

test('de cada comida casera queda solo el nombre', () => {
  const caseros = [
    { id: 'tomate', nombre: 'Tomate', kcal: 18, porciones: [], fuente: {} },
    { id: 'pan-frances', nombre: 'Pan francés', kcal: 272 },
  ];
  assert.deepStrictEqual(caserosParaApi(caseros), ['Tomate', 'Pan francés']);
});

test('el texto del prompt tiene un nombre por línea, después de la explicación', () => {
  const texto = textoCaseros(['Tomate', 'Pan francés']);
  assert.match(texto, /^Comidas de la base de la app\. Para nombrar las comidas y los ingredientes/);
  assert.ok(texto.endsWith(':\nTomate\nPan francés'));
  assert.ok(TEXTO_CASEROS.includes('\nAceite de girasol\n'));
});
