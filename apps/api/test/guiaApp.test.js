// La guía de la app (src/ia/guias/app.md): lo que el coach sabe de la app, para que no prometa lo que no hace.
const test = require('node:test');
const assert = require('node:assert');
const { GUIA_APP, MANUAL_COACH, MANUAL_FUENTES, SISTEMA_COACH } = require('../src/ia/prompts');

test('el coach recibe el manual y, después, la guía de la app', () => {
  assert.ok(MANUAL_COACH.startsWith(MANUAL_FUENTES));
  assert.ok(MANUAL_COACH.endsWith(GUIA_APP));
  assert.match(SISTEMA_COACH, /"Guía de la app"/);
});

test('cubre lo nuevo de la app', () => {
  const temas = ['## Peso y su tendencia', '## Medidas y grasa corporal', '## Agua', '## Tu semana', '## Meta que se ajusta sola', '## Cargar comidas', '## Sin TACC', '## Cuenta y copia en la nube'];
  for (const tema of temas) assert.ok(GUIA_APP.includes(tema), tema);
  assert.match(GUIA_APP, /De la tabla/);
});

test('pone límites: no prometer, no cambiar la meta, no dar por seguro un sin TACC', () => {
  assert.match(GUIA_APP, /no digas que la app lo hace/);
  assert.match(GUIA_APP, /No prometas funciones nuevas/);
  assert.match(GUIA_APP, /Nunca cambia la meta sola/);
  assert.match(GUIA_APP, /No le digas que un producto es seguro para un celíaco/);
});

test('grasa con foto: Premium, solo mayores de 18, sin ropa nunca, fotos que no se guardan y tono neutral', () => {
  assert.match(GUIA_APP, /solo si la edad del perfil es de 18 o más/);
  assert.match(GUIA_APP, /ropa de gimnasio, de playa o ropa interior/);
  assert.match(GUIA_APP, /nunca sin ropa/);
  assert.match(GUIA_APP, /La app no guarda las fotos/);
  assert.match(GUIA_APP, /hasta 30 días/);
  assert.match(GUIA_APP, /no digas que un valor está bien o mal/);
  assert.match(GUIA_APP, /Hasta 2 por mes/);
});

test('la guía de la app no tiene datos de nutrición con fuente (esos van en el manual)', () => {
  assert.doesNotMatch(GUIA_APP, /\((ISSN|IUSCA|ACSM|OMS|AASM|Libro)\b/);
});

test('premium: dónde se ve y cómo se restauran las compras', () => {
  assert.match(GUIA_APP, /Perfil › Suscripción/);
  assert.match(GUIA_APP, /Restaurar compras/);
});

test('grasa con foto: qué intentos cuentan y el tope de rechazos', () => {
  assert.match(GUIA_APP, /no hay una persona o no se ve bien, ese intento no cuenta/);
  assert.match(GUIA_APP, /tope de 6 intentos rechazados por mes/);
});

test('agua: apagada para los usuarios nuevos y dónde se prende', () => {
  assert.match(GUIA_APP, /viene \*\*apagado\*\* para los usuarios nuevos/);
  assert.match(GUIA_APP, /Perfil › Agua › Registrar el agua/);
});
