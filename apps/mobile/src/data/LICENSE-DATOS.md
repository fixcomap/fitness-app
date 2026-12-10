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

## offArgentina.json — Open Food Facts (ODbL)

También es información de [Open Food Facts](https://world.openfoodfacts.org/), bajo la
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (el contenido de cada producto,
bajo la [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/)).

`offArgentina.json` es una base derivada: los productos con país Argentina cuyos valores pasan los filtros de
`scripts/off-argentina.mjs` (que tengan kcal, proteínas, carbohidratos y grasas cada 100 g o 100 ml, que las kcal
cierren con los macros, que no pasen de 900 kcal y que no parezcan cargados por porción), sin los que ya están en
`comunesArgentina.json`. Los valores son los de Open Food Facts, sin revisar a mano. Cada fila es
`[código, nombre, marca, kcal, proteínas, carbohidratos, grasas, alcohol, porción, gramos de la porción, pistas]`.
Esta base derivada se distribuye bajo la misma licencia, **Open Database License (ODbL) 1.0**.

Para regenerarla: `npm run off-argentina` (desde `apps/mobile`); deja el resultado en `scripts/salida/` para
revisarlo antes de copiarlo acá.

## sinTacc.json — Open Food Facts (ODbL)

También es información de [Open Food Facts](https://world.openfoodfacts.org/), bajo la
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

`sinTacc.json` es una base derivada: los códigos de barras de los productos de `offArgentina.json` y de
`comunesArgentina.json` que en Open Food Facts tienen la etiqueta "No gluten" o "Sin TACC", sin los que dicen gluten
entre los alérgenos o las trazas (ver `scripts/sin-tacc.mjs` y `src/lib/comida/reglaSinTacc.ts`). No se deduce nada
de los ingredientes. Esta base derivada se distribuye bajo la misma licencia, **Open Database License (ODbL) 1.0**.

Para regenerarla: `npm run sin-tacc` (desde `apps/mobile`, después de `off-argentina` y `comunes-argentina`); deja
el resultado en `scripts/salida/` para revisarlo antes de copiarlo acá.

## alimentosCaseros.json — USDA FoodData Central (dominio público)

Los valores de las comidas caseras salen de [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy y
FNDDS), que están en dominio público (CC0 1.0). Cada alimento indica de qué registros de FoodData Central salen
(`fuente`).
