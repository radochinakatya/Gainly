import type { DayKey } from '../db/types';

const DAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const DAYS_LOWER = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
/** Пн = 0 … Вс = 6, как в ТЗ (weekdays). */
export const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAY_LETTER = ['П', 'В', 'С', 'Ч', 'П', 'С', 'В'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const p2 = (n: number) => String(n).padStart(2, '0');

/** Ключ дня в локальном времени: «2026-10-29». */
export function dayKey(d = new Date()): DayKey {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** Локальная дата (полдень, чтобы не ловить переход на летнее время) по ключу дня. */
export function parseDay(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export const addDays = (key: DayKey, n: number): DayKey => {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};

export const today = (): DayKey => dayKey();

/** Номер дня недели: понедельник = 0, воскресенье = 6. */
export const weekdayIndex = (key: DayKey): number => (parseDay(key).getDay() + 6) % 7;

export const weekStart = (key: DayKey): DayKey => addDays(key, -weekdayIndex(key));

/** Первое число месяца этой даты. */
export const monthStart = (key: DayKey): DayKey => `${key.slice(0, 8)}01`;

/** Все дни месяца до `key` включительно. */
export function monthDays(key: DayKey): DayKey[] {
  const start = monthStart(key);
  const n = diffDays(start, key) + 1;
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}

/** Семь ключей недели, начиная с понедельника. */
export const weekDays = (key: DayKey): DayKey[] => {
  const s = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};

/** Разница в днях: b − a. */
export const diffDays = (a: DayKey, b: DayKey): number => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);

/** «Четверг, 29 октября» */
export function formatDay(d: Date | DayKey = new Date()): string {
  const x = typeof d === 'string' ? parseDay(d) : d;
  return `${DAYS[x.getDay()]}, ${x.getDate()} ${MONTHS[x.getMonth()]}`;
}

/** «29 октября» */
export function formatDate(key: DayKey): string {
  const d = parseDay(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** «29 окт» */
export function formatDateShort(key: DayKey): string {
  const d = parseDay(key);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** «четверг, 29 октября» */
export function formatDayLower(key: DayKey): string {
  const d = parseDay(key);
  return `${DAYS_LOWER[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** «Сегодня, 29 октября» / «Вчера, 28 октября» / «Четверг, 27 октября» */
export function relativeDay(key: DayKey, now: DayKey = today()): string {
  const diff = diffDays(key, now);
  const date = formatDate(key);
  if (diff === 0) return `Сегодня, ${date}`;
  if (diff === 1) return `Вчера, ${date}`;
  return formatDay(key);
}

export const timeOf = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getHours()}:${p2(d.getMinutes())}`;
};

/** Отдых в плане: «60 с», «2 мин», «2:30». */
export const restLabel = (sec: number): string => (sec < 120 ? `${Math.round(sec)} с` : sec % 60 === 0 ? `${sec / 60} мин` : mmss(sec));

/** Секунды → «2:30». */
export const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${p2(Math.round(sec) % 60)}`;
