// El módulo nativo de HealthKit (@kingstinct/react-native-healthkit), solo en iOS. En Expo Go no existe y
// en Android no se usa: ahí devuelve null y la app sigue sin Apple Salud. Se carga con require dentro de un
// try para que la falta del módulo nativo no rompa la app al abrir.
import { Platform } from 'react-native';

import type { ApiSaludPasos } from '../actividad/fuenteAppleSalud';
import type { ApiPesoSalud } from './sincronizarPeso';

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

// El peso (BodyMass, en kg): leer y escribir, nada más. Los que escribió esta app se reconocen porque su origen
// en Salud es la app.
const PESO_SALUD = 'HKQuantityTypeIdentifierBodyMass';

export function apiPesoSalud(): ApiPesoSalud | null {
  const hk = moduloHealthKit();
  if (!hk) return null;
  return {
    disponible: () => hk.isHealthDataAvailableAsync(),
    pedirPermiso: () => hk.requestAuthorization({ toRead: [PESO_SALUD], toShare: [PESO_SALUD] }),
    leer: async (desde) => {
      const app = hk.currentAppSource().bundleIdentifier;
      const muestras = await hk.queryQuantitySamples(PESO_SALUD, {
        limit: 0, // todas
        unit: 'kg',
        ascending: true,
        filter: { date: { startDate: desde } },
      });
      return muestras.map((m) => ({
        uuid: m.uuid,
        kg: m.quantity,
        medido: m.startDate.toISOString(),
        deLaApp: m.sourceRevision?.source.bundleIdentifier === app,
      }));
    },
    escribir: async (kg, medido) => (await hk.saveQuantitySample(PESO_SALUD, 'kg', kg, medido, medido))?.uuid ?? null,
    borrar: async (uuid) => {
      await hk.deleteObjects(PESO_SALUD, { uuid });
    },
  };
}
