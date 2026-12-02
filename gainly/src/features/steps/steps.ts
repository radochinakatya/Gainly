import { PermissionsAndroid, Platform } from 'react-native';
import Native, { type StepsNative, type SamsungNativeStatus } from '../../../modules/gainly-steps';
import { getAppSettings, getMeta, META, setMeta } from '../../shared/db/meta';
import type { DayKey, StepsSource } from '../../shared/db/types';
import { addDays, diffDays, parseDay, today } from '../../shared/lib/dates';
import { STEPS_ID } from '../habits/lib/habits';
import { setValue } from '../habits/repo';

/**
 * Шаги без Health Connect. Два источника:
 *  - Samsung Health: через Samsung Health Data SDK, приложение просит разрешение у Samsung Health;
 *  - шагомер телефона: системный датчик шагов, считает и тогда, когда Samsung Health не установлен.
 * Если ни то ни другое не подключено, шаги вносятся вручную.
 */

// ---------- доступ к нативному модулю (подменяется в тестах) ----------

let native: StepsNative | null | undefined;
let requestPermission: () => Promise<boolean> = async () => {
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION, {
    title: 'Доступ к шагам',
    message: 'Gainly считает шаги по датчику телефона. Данные остаются на телефоне.',
    buttonPositive: 'Разрешить',
    buttonNegative: 'Не сейчас',
  });
  return r === PermissionsAndroid.RESULTS.GRANTED;
};

export function setStepsNative(n: StepsNative | null | undefined, permission?: () => Promise<boolean>) {
  native = n;
  if (permission) requestPermission = permission;
}

const mod = (): StepsNative | null => (native !== undefined ? native : Platform.OS === 'android' ? Native : null);

// ---------- источник ----------

export async function getStepsSource(): Promise<StepsSource> {
  return (await getAppSettings()).stepsSource ?? 'manual';
}

export async function setStepsSource(source: StepsSource) {
  const cur = await getAppSettings();
  await setMeta(META.app, { ...cur, stepsSource: source });
}

// ---------- Samsung Health ----------

/** Состояние Samsung Health для экрана: 'no-module' — приложение запущено без собственной сборки (Expo Go). */
export type SamsungStatus = 'no-module' | 'unsupported' | SamsungNativeStatus;

export async function samsungStatus(): Promise<SamsungStatus> {
  const m = mod();
  if (!m) return Platform.OS === 'android' || native === null ? 'no-module' : 'unsupported';
  try {
    return await m.samsungStatus();
  } catch {
    return 'error';
  }
}

export const SAMSUNG_TEXT: Record<SamsungStatus, string> = {
  'no-module': 'Нужна собственная сборка Gainly (dev build или APK). В Expo Go доступа к Samsung Health нет.',
  unsupported: 'Samsung Health есть только на Android.',
  'no-sdk': 'В сборку не добавлен Samsung Health Data SDK. Положи файл samsung-health-data-api.aar в modules/gainly-steps/android/libs и пересобери приложение.',
  'not-installed': 'Samsung Health не установлен. Установи его из Galaxy Store или Google Play.',
  'old-version': 'Версия Samsung Health устарела. Нужна 6.30.2 или новее: обнови приложение.',
  disabled: 'Samsung Health отключён. Включи его в настройках телефона (Приложения → Samsung Health).',
  ready: 'Samsung Health найден. Нажми «Подключить», и он спросит разрешение на шаги.',
  granted: 'Подключено: шаги берутся из Samsung Health.',
  error: 'Samsung Health не ответил. Включи в нём режим разработчика (Настройки → О Samsung Health, 10 нажатий на версию) и повтори.',
};

export type ConnectResult = { ok: boolean; message: string };

/** Просит разрешение у Samsung Health (его собственное окно) и включает источник. */
export async function connectSamsung(): Promise<ConnectResult> {
  const status = await samsungStatus();
  if (status !== 'ready' && status !== 'granted') return { ok: false, message: SAMSUNG_TEXT[status] };
  const m = mod()!;
  let granted = false;
  try {
    granted = await m.samsungRequestPermission();
  } catch {
    granted = false;
  }
  if (!granted) {
    return { ok: false, message: 'Разрешение не получено. Samsung Health не отдаёт шаги, пока в нём не включён режим разработчика (Настройки → О Samsung Health → 10 нажатий на версию → «Режим разработчика (Samsung Health Data SDK)» → «Режим разработчика для чтения данных»).' };
  }
  await setStepsSource('samsung');
  await syncSteps();
  return { ok: true, message: SAMSUNG_TEXT.granted };
}

async function syncSamsung(days: number, now: DayKey): Promise<boolean> {
  const m = mod();
  if (!m) return false;
  try {
    for (let i = 0; i < days; i++) {
      const day = addDays(now, -i);
      const start = parseDay(day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      await setValue(STEPS_ID, day, Math.round(await m.samsungSteps(start.getTime(), end.getTime())));
    }
    return true;
  } catch {
    return false;
  }
}

// ---------- шагомер телефона ----------

export type SensorStatus = 'no-module' | 'unsupported' | 'no-sensor' | 'need-permission' | 'ready';

export async function sensorStatus(): Promise<SensorStatus> {
  const m = mod();
  if (!m) return Platform.OS === 'android' || native === null ? 'no-module' : 'unsupported';
  try {
    if (!(await m.sensorAvailable())) return 'no-sensor';
    return (await m.sensorPermissionGranted()) ? 'ready' : 'need-permission';
  } catch {
    return 'no-sensor';
  }
}

export const SENSOR_TEXT: Record<SensorStatus, string> = {
  'no-module': 'Нужна собственная сборка Gainly (dev build или APK). В Expo Go шагомера нет.',
  unsupported: 'Шагомер доступен только на Android.',
  'no-sensor': 'В телефоне нет датчика шагов.',
  'need-permission': 'Нажми «Разрешить»: Android спросит разрешение на распознавание физической активности.',
  ready: 'Шаги считаются по датчику телефона.',
};

/** Состояние учёта по датчику: счётчик телефона копит шаги с перезагрузки, поэтому запоминаем прошлый отсчёт. */
export type SensorState = { day: DayKey; today: number; last: number; boot: number };
export type SensorSample = { value: number; boot: number };

/**
 * Превращает очередной отсчёт счётчика в шаги по дням.
 * Шаги между отсчётами достаются тому дню, в который отсчёт сделан; если приложение не открывали несколько дней,
 * прирост делится поровну между этими днями. После перезагрузки телефона счётчик обнуляется: тогда весь отсчёт — новые шаги.
 */
export function applySensorSample(prev: SensorState | null, s: SensorSample, day: DayKey): { state: SensorState; writes: { day: DayKey; steps: number }[] } {
  if (!prev) return { state: { day, today: 0, last: s.value, boot: s.boot }, writes: [{ day, steps: 0 }] };
  const reset = (s.boot >= 0 && prev.boot >= 0 && s.boot !== prev.boot) || s.value < prev.last;
  const delta = Math.max(0, Math.round(reset ? s.value : s.value - prev.last));
  const gap = Math.max(0, diffDays(prev.day, day));
  if (gap === 0) {
    const total = prev.today + delta;
    return { state: { day, today: total, last: s.value, boot: s.boot }, writes: [{ day, steps: total }] };
  }
  const per = Math.floor(delta / (gap + 1));
  const writes = [{ day: prev.day, steps: prev.today + per }];
  for (let i = 1; i < gap; i++) writes.push({ day: addDays(prev.day, i), steps: per });
  const todaySteps = delta - per * gap;
  writes.push({ day, steps: todaySteps });
  return { state: { day, today: todaySteps, last: s.value, boot: s.boot }, writes };
}

const SENSOR_KEY = 'stepSensor';

async function syncSensor(now: DayKey): Promise<boolean> {
  const m = mod();
  if (!m) return false;
  try {
    const sample = await m.readStepCounter();
    const prev = await getMeta<SensorState | null>(SENSOR_KEY, null);
    const { state, writes } = applySensorSample(prev, sample, now);
    await setMeta(SENSOR_KEY, state);
    for (const w of writes) await setValue(STEPS_ID, w.day, w.steps);
    return true;
  } catch {
    return false;
  }
}

/** Запрашивает у Android разрешение на распознавание активности и включает шагомер. */
export async function connectSensor(): Promise<ConnectResult> {
  let status = await sensorStatus();
  if (status === 'need-permission') {
    const ok = await requestPermission().catch(() => false);
    if (!ok) return { ok: false, message: 'Разрешение не выдано. Его можно включить в настройках телефона: Приложения → Gainly → Разрешения → Физическая активность.' };
    status = await sensorStatus();
  }
  if (status !== 'ready') return { ok: false, message: SENSOR_TEXT[status] };
  await setStepsSource('sensor');
  await syncSteps();
  return { ok: true, message: SENSOR_TEXT.ready };
}

export async function disconnectSteps() {
  await setStepsSource('manual');
}

/** Подтягивает шаги из выбранного источника. Тихо ничего не делает, если источник не подключён или недоступен. */
export async function syncSteps(days = 7, now: DayKey = today()): Promise<boolean> {
  const source = await getStepsSource();
  if (source === 'samsung') return syncSamsung(days, now);
  if (source === 'sensor') return syncSensor(now);
  return false;
}
