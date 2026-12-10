import * as Notifications from 'expo-notifications';

import { AVISOS_PROGRAMADOS, cancelarRecordatorioPeso, programarRecordatorioPeso } from './avisoPeso';
import { MENSAJES_RECORDATORIO_PESO, RECORDATORIO_PESO_POR_DEFECTO, type RecordatorioPeso } from './recordatorioPeso';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
}));

const mock = Notifications as jest.Mocked<typeof Notifications>;
const permiso = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as unknown as Notifications.NotificationPermissionsStatus;
const prendido: RecordatorioPeso = { activo: true, hora: 7, minuto: 30, dias: [1, 5] };
const ahora = new Date(2026, 11, 3, 10, 0); // jueves

beforeEach(() => jest.clearAllMocks());

test('apagado: cancela los avisos y no pide permiso', async () => {
  expect(await programarRecordatorioPeso(RECORDATORIO_PESO_POR_DEFECTO, { ahora })).toBe(true);
  expect(mock.getAllScheduledNotificationsAsync).toHaveBeenCalled();
  expect(mock.getPermissionsAsync).not.toHaveBeenCalled();
  expect(mock.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('prendido y con permiso: los próximos avisos con fecha, cada uno con su mensaje', async () => {
  mock.getPermissionsAsync.mockResolvedValue(permiso(true));
  expect(await programarRecordatorioPeso(prendido, { ahora })).toBe(true);
  const llamadas = mock.scheduleNotificationAsync.mock.calls.map(([n]) => n);
  expect(llamadas).toHaveLength(AVISOS_PROGRAMADOS);
  expect(llamadas[0]).toEqual({
    identifier: 'recordatorio-peso-0',
    content: { title: 'Peso', body: expect.any(String) },
    trigger: { type: 'date', date: new Date(2026, 11, 4, 7, 30), channelId: 'recordatorios' },
  });
  const cuerpos = llamadas.map((n) => n.content.body);
  for (const c of cuerpos) expect(MENSAJES_RECORDATORIO_PESO).toContain(c);
  for (let i = 1; i < cuerpos.length; i++) expect(cuerpos[i]).not.toBe(cuerpos[i - 1]);
});

test('pide el permiso al prenderlo; si dice que no, no programa nada', async () => {
  mock.getPermissionsAsync.mockResolvedValue(permiso(false));
  mock.requestPermissionsAsync.mockResolvedValue(permiso(false));
  expect(await programarRecordatorioPeso(prendido, { ahora })).toBe(false);
  expect(mock.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(mock.scheduleNotificationAsync).not.toHaveBeenCalled();
  // si ya lo negó para siempre, ni lo vuelve a pedir
  mock.getPermissionsAsync.mockResolvedValue(permiso(false, false));
  expect(await programarRecordatorioPeso(prendido, { ahora })).toBe(false);
  expect(mock.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

test('al abrir la app se reprograma sin pedir permiso', async () => {
  mock.getPermissionsAsync.mockResolvedValue(permiso(false));
  expect(await programarRecordatorioPeso(prendido, { ahora, pedirPermiso: false })).toBe(false);
  expect(mock.requestPermissionsAsync).not.toHaveBeenCalled();
});

test('cancelar: sólo los del recordatorio de peso', async () => {
  mock.getAllScheduledNotificationsAsync.mockResolvedValue([
    { identifier: 'recordatorio-peso-0' },
    { identifier: 'fin-descanso' },
    { identifier: 'recordatorio-peso-1' },
  ] as Notifications.NotificationRequest[]);
  await cancelarRecordatorioPeso();
  expect(mock.cancelScheduledNotificationAsync.mock.calls.map(([id]) => id)).toEqual([
    'recordatorio-peso-0',
    'recordatorio-peso-1',
  ]);
});
