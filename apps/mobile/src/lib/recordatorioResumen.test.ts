import * as Notifications from 'expo-notifications';

import { AVISOS_RESUMEN_PROGRAMADOS, programarRecordatorioResumen } from './avisoResumen';
import {
  leerRecordatorioResumen,
  MENSAJES_RECORDATORIO_RESUMEN,
  proximosAvisosResumen,
  RECORDATORIO_RESUMEN_POR_DEFECTO,
} from './recordatorioResumen';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn(async () => [
    { identifier: 'recordatorio-peso-0' },
    { identifier: 'recordatorio-resumen-0' },
  ]),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
}));
const mock = Notifications as jest.Mocked<typeof Notifications>;

beforeEach(() => jest.clearAllMocks());

test('apagado por defecto, los lunes a las 9', () => {
  expect(RECORDATORIO_RESUMEN_POR_DEFECTO).toEqual({ activo: false, hora: 9, minuto: 0, dias: [1] });
  expect(leerRecordatorioResumen(undefined)).toEqual(RECORDATORIO_RESUMEN_POR_DEFECTO);
  // lo guardado, siempre los lunes aunque diga otro día
  expect(leerRecordatorioResumen({ activo: true, hora: 8, minuto: 30, dias: [3] })).toEqual({
    activo: true,
    hora: 8,
    minuto: 30,
    dias: [1],
  });
});

test('un aviso por lunes, con mensajes que rotan sin repetirse seguidos y sin culpa', () => {
  const avisos = proximosAvisosResumen({ ...RECORDATORIO_RESUMEN_POR_DEFECTO, activo: true }, new Date(2026, 11, 3), 12);
  expect(avisos).toHaveLength(12);
  expect(avisos[0].fecha).toEqual(new Date(2026, 11, 7, 9, 0)); // el lunes siguiente al jueves 3
  for (const a of avisos) expect(a.fecha.getDay()).toBe(1);
  for (let i = 1; i < avisos.length; i++) expect(avisos[i].mensaje).not.toBe(avisos[i - 1].mensaje);
  for (const m of MENSAJES_RECORDATORIO_RESUMEN) expect(m).not.toMatch(/deberías|tenés que|te pasaste|peso/i);
});

test('programa los suyos sin tocar los del recordatorio de peso', async () => {
  const ok = await programarRecordatorioResumen({ ...RECORDATORIO_RESUMEN_POR_DEFECTO, activo: true }, {
    ahora: new Date(2026, 11, 3),
  });
  expect(ok).toBe(true);
  expect(mock.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
  expect(mock.cancelScheduledNotificationAsync).toHaveBeenCalledWith('recordatorio-resumen-0');
  expect(mock.scheduleNotificationAsync).toHaveBeenCalledTimes(AVISOS_RESUMEN_PROGRAMADOS);
  expect(mock.scheduleNotificationAsync.mock.calls[0][0]).toMatchObject({
    identifier: 'recordatorio-resumen-0',
    content: { title: 'Tu semana' },
  });
});
