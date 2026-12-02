import { getAppSettings } from '../../shared/db/meta';
import { getStore } from '../../shared/db/store';
import type { DayKey, Habit, HabitLog } from '../../shared/db/types';
import { addDays, today } from '../../shared/lib/dates';
import { uid } from '../../shared/lib/id';
import { STEPS_ID, WATER_ID, type Values } from './lib/habits';

const logId = (habitId: string, date: DayKey) => `${habitId}|${date}`;

/** Вода и шаги встроены: цель берётся из настроек. Остальные привычки — пользовательские. */
export async function builtinHabits(): Promise<Habit[]> {
  const s = await getAppSettings();
  return [
    { id: WATER_ID, name: 'Вода', kind: 'count', target: s.waterGoal, step: 250, unit: 'мл', schedule: { type: 'daily' }, archived: false, order: -2 },
    { id: STEPS_ID, name: 'Шаги', kind: 'count', target: s.stepsGoal, step: 1000, unit: 'шагов', schedule: { type: 'daily' }, archived: false, order: -1 },
  ];
}

export async function userHabits(): Promise<Habit[]> {
  const list = await (await getStore()).query<Habit>('habits', { eq: { archived: false }, orderBy: 'order' });
  return list;
}

export async function saveHabit(h: Omit<Habit, 'id' | 'order' | 'archived'> & Partial<Pick<Habit, 'id' | 'order' | 'archived'>>) {
  const store = await getStore();
  const order = h.order ?? (await store.count('habits'));
  await store.put<Habit>('habits', { ...h, id: h.id ?? uid(), order, archived: h.archived ?? false });
}

export async function archiveHabit(id: string) {
  const store = await getStore();
  const h = await store.get<Habit>('habits', id);
  if (h) await store.put('habits', { ...h, archived: true });
}

export async function logsBetween(from: DayKey, to: DayKey) {
  return (await getStore()).query<HabitLog>('habitLogs', { gte: { date: from }, lte: { date: to } });
}

export async function logsFor(habitId: string, from: DayKey, to: DayKey): Promise<Values> {
  const rows = await (await getStore()).query<HabitLog>('habitLogs', { eq: { habitId }, gte: { date: from }, lte: { date: to } });
  return new Map(rows.map((r) => [r.date, r.value]));
}

export async function getValue(habitId: string, date: DayKey = today()): Promise<number> {
  return (await (await getStore()).get<HabitLog>('habitLogs', logId(habitId, date)))?.value ?? 0;
}

export async function setValue(habitId: string, date: DayKey, value: number) {
  const store = await getStore();
  if (value <= 0) await store.remove('habitLogs', logId(habitId, date));
  else await store.put<HabitLog>('habitLogs', { id: logId(habitId, date), habitId, date, value });
}

export async function addValue(habitId: string, delta: number, date: DayKey = today(), max = Infinity) {
  const next = Math.min(max, Math.max(0, (await getValue(habitId, date)) + delta));
  await setValue(habitId, date, next);
  return next;
}

/** Все значения привычек за период: habitId → (день → значение). */
export async function valuesByHabit(from: DayKey, to: DayKey): Promise<Map<string, Values>> {
  const out = new Map<string, Values>();
  for (const l of await logsBetween(from, to)) {
    const m = out.get(l.habitId) ?? new Map<DayKey, number>();
    m.set(l.date, l.value);
    out.set(l.habitId, m);
  }
  return out;
}

export const dayRange = (days: number, end: DayKey = today()) => ({ from: addDays(end, -(days - 1)), to: end });
