// Nombres de las comidas caseras de la app, copiados en la API para el prompt de la foto: así la IA nombra
// los ingredientes como están en la base del celu y la app los encuentra (la imagen de Cloud Run se
// construye solo con apps/api). caseros.json se regenera con scripts/sincronizar-caseros.js y un test
// avisa si quedó viejo.

// De las comidas caseras de la app (apps/mobile/src/data/alimentosCaseros.json) a lo que usa la API: el nombre.
function caserosParaApi(caseros) {
  return caseros.map(({ nombre }) => nombre);
}

function textoCaseros(nombres) {
  return (
    'Comidas de la base de la app. Para nombrar las comidas y los ingredientes, usá uno de estos nombres tal cual ' +
    `si es esa misma comida; si no está, un nombre común y corto:\n${nombres.join('\n')}`
  );
}

const CASEROS = require('./caseros.json');
const TEXTO_CASEROS = textoCaseros(CASEROS);

module.exports = { CASEROS, TEXTO_CASEROS, caserosParaApi, textoCaseros };
