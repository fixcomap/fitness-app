// Lo que muestra "Acerca de" en Perfil: de dónde salen los datos (con su licencia) y los créditos.
// El detalle de las licencias de las bases que trae la app está en src/data/LICENSE-DATOS.md.

export interface FuenteDatos {
  nombre: string;
  usoEnLaApp: string;
  licencia: string;
  url: string;
}

export const FUENTES_DATOS: readonly FuenteDatos[] = [
  {
    nombre: 'USDA FoodData Central',
    usoEnLaApp: 'Valores de las comidas caseras (milanesa, arroz, leche…).',
    licencia: 'Dominio público (CC0), del Departamento de Agricultura de EE. UU.',
    url: 'https://fdc.nal.usda.gov/',
  },
  {
    nombre: 'Open Food Facts',
    usoEnLaApp:
      'Envasados por código de barras y búsqueda, y la base de comunes de Argentina, una base derivada que se ' +
      'distribuye bajo la misma licencia.',
    licencia: 'Open Database License (ODbL) 1.0; contenido de cada producto bajo Database Contents License.',
    url: 'https://world.openfoodfacts.org/',
  },
];

export interface Credito {
  que: string;
  quien: string;
}

export const CREDITOS: readonly Credito[] = [
  { que: 'Datos de productos envasados', quien: 'Colaboradores de Open Food Facts' },
  { que: 'Videos de ejercicios', quien: 'Sus autores en YouTube (el canal se ve en cada ejercicio)' },
  { que: 'Mapa muscular', quien: 'react-native-body-highlighter (licencia MIT)' },
  { que: 'Íconos', quien: 'Ionicons (licencia MIT)' },
];
