// Notificaciones locales con fecha, cada una con su mensaje (un aviso semanal de expo-notifications repetiría
// siempre el mismo texto): se programan las próximas y se reprograman al abrir la app. Las usan el
// recordatorio de pesarse (avisoPeso.ts) y el del resumen de los lunes (avisoResumen.ts), cada uno con su
// prefijo para no pisarse.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

const CANAL = 'recordatorios';

export async function cancelarAvisos(prefijo: string): Promise<void> {
  try {
    const programadas = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      programadas
        .filter((n) => n.identifier.startsWith(prefijo))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Nada que cancelar.
  }
}

// "Borrar mis datos": todas las notificaciones que programó la app (el fin del descanso, el recordatorio de
// pesarse, el aviso de los lunes y las que se sumen), para que no sigan llegando sin datos.
export async function cancelarTodosLosAvisos(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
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

// Cancela los avisos del prefijo y programa los nuevos. false si había que programar y no se pudo (sin permiso
// o un error).
export async function programarAvisos({
  prefijo,
  titulo,
  avisos,
  pedirPermiso,
}: {
  prefijo: string;
  titulo: string;
  avisos: readonly { fecha: Date; mensaje: string }[];
  pedirPermiso: boolean;
}): Promise<boolean> {
  await cancelarAvisos(prefijo);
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
        identifier: `${prefijo}${i}`,
        content: { title: titulo, body: mensaje },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fecha, channelId: CANAL },
      });
    }
    return true;
  } catch {
    await cancelarAvisos(prefijo);
    return false;
  }
}
