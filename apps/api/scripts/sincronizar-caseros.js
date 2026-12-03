// Copia los nombres de las comidas caseras de la app a la API (src/ia/caseros.json).
// Uso, desde apps/api: node scripts/sincronizar-caseros.js
const fs = require('fs');
const path = require('path');
const { caserosParaApi } = require('../src/ia/caseros');

const origen = path.join(__dirname, '../../mobile/src/data/alimentosCaseros.json');
const destino = path.join(__dirname, '../src/ia/caseros.json');

const caseros = caserosParaApi(JSON.parse(fs.readFileSync(origen, 'utf8')));
fs.writeFileSync(destino, `${JSON.stringify(caseros, null, 2)}\n`);
console.log(`${caseros.length} comidas caseras en src/ia/caseros.json`);
