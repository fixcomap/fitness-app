import * as Notifications from 'expo-notifications';

import { cancelarTodosLosAvisos } from './avisos';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
}));

const mock = Notifications as jest.Mocked<typeof Notifications>;

beforeEach(() => jest.clearAllMocks());

test('borrar mis datos cancela todas las notificaciones programadas (descanso, peso y lunes)', async () => {
  await cancelarTodosLosAvisos();
  expect(mock.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
});

test('si cancelar falla, no rompe el borrado', async () => {
  mock.cancelAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('sin módulo'));
  await expect(cancelarTodosLosAvisos()).resolves.toBeUndefined();
});
