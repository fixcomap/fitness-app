// Fuente de actividad que usa la app: Health Connect en Android y el podómetro en iOS.
// Si Health Connect no está o no hay permiso, la app sigue con las cargas manuales.
import * as HealthConnect from 'react-native-health-connect';
import { Platform } from 'react-native';

import { guardarPermisoSaludPedido, leerPermisoSaludPedido } from '../almacenamiento';
import type { FuenteActividad } from './FuenteActividad';
import { crearFuenteHealthConnect } from './fuenteHealthConnect';
import { crearFuentePodometro } from './fuentePodometro';

export const fuenteActividad: FuenteActividad =
  Platform.OS === 'android'
    ? crearFuenteHealthConnect(HealthConnect, {
        yaPreguntamos: leerPermisoSaludPedido,
        marcarPreguntado: guardarPermisoSaludPedido,
      })
    : crearFuentePodometro();
