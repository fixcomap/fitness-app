// Programa el recordatorio de pesarse (ver recordatorioPeso.ts). Son notificaciones locales con fecha, cada
// una con su mensaje (un aviso semanal de expo-notifications repetiría siempre el mismo texto): se programan
// los próximos y se reprograman cada vez que se abre la app. El permiso se pide recién cuando el usuario prende
// el recordatorio.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { proximosAvisos, TITULO_RECORDATORIO_PESO, type RecordatorioPeso } from './recordatorioPeso';

const CANAL = 'recordatorios';
const PREFIJO = 'recordatorio-peso-';
// Cuántos avisos quedan programados: con un día por semana alcanzan para más de 9 meses; con todos los días,
// para 40 días. iOS acepta hasta 64 notificaciones programadas por app.
export const AVISOS_PROGRAMADOS = 40;

export async function cancelarRecordatorioPeso(): Promise<void> {
  try {
    const programadas = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      programadas
        .filter((n) => n.identifier.startsWith(PREFIJO))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Nada que cancelar.
  }
}

async function hayPermiso(pedir: boolean): Promise<boolean> {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted) return true;
  if (!pedir || !canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// Reprograma los avisos según el recordatorio (apagado: los cancela). Devuelve false si está prendido pero no
// se pudo programar (sin permiso para notificaciones o un error). Al abrir la app se reprograma sin pedir
// permiso (pedirPermiso: false).
export async function programarRecordatorioPeso(
  recordatorio: RecordatorioPeso,
  { pedirPermiso = true, ahora = new Date() }: { pedirPermiso?: boolean; ahora?: Date } = {},
): Promise<boolean> {
  await cancelarRecordatorioPeso();
  const avisos = proximosAvisos(recordatorio, ahora, AVISOS_PROGRAMADOS);
  if (avisos.length === 0) return true;
  try {
    if (!(await hayPermiso(pedirPermiso))) return false;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL, {
        name: 'Recordatorios',
        importance: AndroidImportance.DEFAULT,
      });
    }
    for (const [i, { fecha, mensaje }] of avisos.entries()) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIJO}${i}`,
        content: { title: TITULO_RECORDATORIO_PESO, body: mensaje },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fecha, channelId: CANAL },
      });
    }
    return true;
  } catch {
    await cancelarRecordatorioPeso();
    return false;
  }
}
