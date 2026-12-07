// El módulo nativo de HealthKit (@kingstinct/react-native-healthkit), solo en iOS. En Expo Go no existe y
// en Android no se usa: ahí devuelve null y la app sigue sin Apple Salud. Se carga con require dentro de un
// try para que la falta del módulo nativo no rompa la app al abrir.
import { Platform } from 'react-native';

import type { ApiSaludPasos } from '../actividad/fuenteAppleSalud';

type ModuloHealthKit = typeof import('@kingstinct/react-native-healthkit');

let modulo: ModuloHealthKit | null | undefined;

export function moduloHealthKit(): ModuloHealthKit | null {
  if (modulo !== undefined) return modulo;
  if (Platform.OS !== 'ios') return (modulo = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('@kingstinct/react-native-healthkit') as ModuloHealthKit;
  } catch {
    modulo = null;
  }
  return modulo;
}

// Lo que usa la fuente de pasos, con los tipos simples de fuenteAppleSalud.ts.
export function apiSaludPasos(): ApiSaludPasos | null {
  const hk = moduloHealthKit();
  if (!hk) return null;
  return {
    isHealthDataAvailableAsync: () => hk.isHealthDataAvailableAsync(),
    getRequestStatusForAuthorization: (tipos) => hk.getRequestStatusForAuthorization(tipos),
    requestAuthorization: (tipos) => hk.requestAuthorization(tipos),
    queryStatisticsForQuantity: (tipo, estadisticas, opciones) => hk.queryStatisticsForQuantity(tipo, estadisticas, opciones),
    queryStatisticsCollectionForQuantity: (tipo, estadisticas, ancla, intervalo, opciones) =>
      hk.queryStatisticsCollectionForQuantity(tipo, estadisticas, ancla, intervalo, opciones),
  };
}
