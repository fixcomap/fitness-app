# Licencias de los datos de esta carpeta

## comunesArgentina.json — Open Food Facts (ODbL)

Contiene información de [Open Food Facts](https://world.openfoodfacts.org/), que está disponible bajo la
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). El contenido de cada producto
está bajo la [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/).

`comunesArgentina.json` es una base derivada: una selección de productos de Argentina, revisada con los filtros de
`scripts/comunes-argentina.mjs` (que las kcal cierren con los macros y estén en un rango razonable para su categoría),
con nombres y sinónimos propios. Algunos valores se verificaron a mano con la etiqueta del producto
(`scripts/comunes-argentina.verificados.json`). Esta base derivada se distribuye bajo la misma licencia,
**Open Database License (ODbL) 1.0**: se puede usar, copiar y adaptar citando a Open Food Facts como fuente y
compartiendo las adaptaciones bajo la misma licencia.

Para regenerarla: `npm run comunes-argentina` (desde `apps/mobile`).

## alimentosCaseros.json — USDA FoodData Central (dominio público)

Los valores de las comidas caseras salen de [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy y
FNDDS), que están en dominio público (CC0 1.0). Cada alimento indica de qué registros de FoodData Central salen
(`fuente`).
