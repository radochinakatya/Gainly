import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

let configured = false;

/** Один раз: уведомления показываются и поверх открытого приложения. */
export function configureNotifications() {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  } catch {
    // уведомления недоступны в этой среде
  }
}

export async function ensurePermission(): Promise<boolean> {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  try {
    // eslint-disable-next-line import/namespace
    await Notifications.setNotificationChannelAsync('default', { name: 'Gainly', importance: Notifications.AndroidImportance.DEFAULT });
  } catch {
    // канал не создался — используем системный
  }
}

type Content = { title: string; body: string; sound?: boolean };

export async function cancelReminder(id: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // нечего отменять
  }
}

/** Каждый день в заданное время: «Вечернее напоминание». Повторный вызов заменяет прежнее. */
export async function scheduleDaily(id: string, hour: number, minute: number, c: Content) {
  await cancelReminder(id);
  if (!(await ensurePermission())) return false;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: c.title, body: c.body, sound: c.sound ?? false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
  });
  return true;
}

/** Раз в неделю. weekday: 1 = воскресенье … 7 = суббота (как в expo-notifications). */
export async function scheduleWeekly(id: string, weekday: number, hour: number, minute: number, c: Content) {
  await cancelReminder(id);
  if (!(await ensurePermission())) return false;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: c.title, body: c.body, sound: c.sound ?? false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute },
  });
  return true;
}

/** Один раз через N секунд: окончание отдыха, вопрос о сытости. */
export async function scheduleIn(id: string, seconds: number, c: Content & { data?: Record<string, unknown> }) {
  await cancelReminder(id);
  if (seconds <= 0 || !(await ensurePermission())) return false;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: c.title, body: c.body, sound: c.sound ?? false, data: c.data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)) },
  });
  return true;
}

export const REMINDER = { evening: 'reminder-evening', backup: 'reminder-backup', rest: 'rest-timer', feeling: 'feeling-' } as const;

/** Приводит запланированные напоминания в соответствие с настройками. */
export async function syncReminders(s: { remindEvening: boolean; remindBackup: boolean }) {
  if (s.remindEvening) await scheduleDaily(REMINDER.evening, 21, 0, { title: 'Как прошёл день?', body: 'Загляни в Gainly: отметь еду, воду и привычки' });
  else await cancelReminder(REMINDER.evening);
  if (s.remindBackup) await scheduleWeekly(REMINDER.backup, 1, 20, 0, { title: 'Резервная копия', body: 'Сохрани копию данных: они хранятся только на телефоне' });
  else await cancelReminder(REMINDER.backup);
}
