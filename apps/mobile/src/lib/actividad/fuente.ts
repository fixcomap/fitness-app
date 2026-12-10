// Fuente de actividad que usa la app: Health Connect en Android y Apple Salud en iOS (o el podómetro, si
// Salud no está: Expo Go, el simulador).
// Si Health Connect no está o no hay permiso, la app sigue con las cargas manuales.
import * as HealthConnect from 'react-native-health-connect';
import { Linking, Platform } from 'react-native';

import { guardarPermisoSaludPedido, leerPermisoSaludPedido } from '../almacenamiento';
import { apiSaludPasos } from '../salud/healthkit';
import type { FuenteActividad } from './FuenteActividad';
import { crearFuenteAppleSalud } from './fuenteAppleSalud';
import { crearFuenteHealthConnect } from './fuenteHealthConnect';
import { crearFuentePodometro } from './fuentePodometro';

export const fuenteActividad: FuenteActividad =
  Platform.OS === 'android'
    ? crearFuenteHealthConnect(HealthConnect, {
        yaPreguntamos: leerPermisoSaludPedido,
        marcarPreguntado: guardarPermisoSaludPedido,
      })
    : crearFuenteAppleSalud(apiSaludPasos(), crearFuentePodometro(), (donde) => {
        if (donde === 'salud') Linking.openURL('x-apple-health://').catch(() => Linking.openSettings());
        else Linking.openSettings().catch(() => {});
      });
