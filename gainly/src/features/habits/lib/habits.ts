import type { DayKey, Habit } from '../../../shared/db/types';
import { addDays, weekDays, weekdayIndex } from '../../../shared/lib/dates';

export const WATER_ID = 'water';
export const STEPS_ID = 'steps';

export type HabitLike = Pick<Habit, 'kind' | 'target' | 'schedule'>;
export type Values = Map<DayKey, number>;

/** Запланирована ли привычка на этот день. «N раз в неделю» можно закрыть в любой день. */
export function isScheduled(h: Pick<Habit, 'schedule'>, date: DayKey): boolean {
  const s = h.schedule;
  if (s.type === 'weekdays') return s.days.includes(weekdayIndex(date));
  return true;
}

/** Выполнена ли привычка при таком значении за день. */
export function isDone(h: HabitLike, value: number | undefined): boolean {
  if (!value) return false;
  return h.kind === 'count' ? value >= (h.target ?? 1) : value >= 1;
}

/** Серия: подряд выполненные запланированные дни. Сегодняшний день, пока он не закрыт, серию не рвёт. */
export function habitStreak(h: HabitLike, values: Values, todayKey: DayKey, maxDays = 400): { count: number; unit: 'days' | 'weeks' } {
  if (h.schedule.type === 'perWeek') {
    const need = h.schedule.times;
    let weeks = 0;
    for (let w = 0; w < maxDays / 7; w++) {
      const days = weekDays(addDays(todayKey, -7 * w));
      const done = days.filter((d) => d <= todayKey && isDone(h, values.get(d))).length;
      if (done >= need) weeks += 1;
      else if (w > 0) break;
    }
    return { count: weeks, unit: 'weeks' };
  }
  let count = 0;
  for (let i = 0; i < maxDays; i++) {
    const d = addDays(todayKey, -i);
    if (!isScheduled(h as Pick<Habit, 'schedule'>, d)) continue;
    if (isDone(h, values.get(d))) count += 1;
    else if (i > 0) break;
  }
  return { count, unit: 'days' };
}

/** Серия «дней с активностью»: еда, вода, тренировка, замер, любая привычка. */
export function activityStreak(activeDays: Set<DayKey>, todayKey: DayKey): number {
  let count = 0;
  for (let i = 0; i < 1000; i++) {
    const d = addDays(todayKey, -i);
    if (activeDays.has(d)) count += 1;
    else if (i > 0) break;
  }
  return count;
}

export type HeatCell = { date: DayKey; level: 0 | 1 | 2 | 3 | null };

/**
 * Тепловая карта: 12 недель по 7 дней, колонки — недели (последняя заканчивается воскресеньем текущей).
 * Уровень — доля выполненных привычек дня. Будущие дни — null.
 */
export function heatmap(
  habits: { habit: HabitLike; values: Values }[],
  todayKey: DayKey,
  weeks = 12,
): { cells: HeatCell[]; percent: number } {
  const start = addDays(weekDays(todayKey)[0], -7 * (weeks - 1));
  const cells: HeatCell[] = [];
  let done = 0;
  let planned = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i);
    if (date > todayKey) {
      cells.push({ date, level: null });
      continue;
    }
    let d = 0;
    let p = 0;
    for (const { habit, values } of habits) {
      if (!isScheduled(habit as Pick<Habit, 'schedule'>, date)) continue;
      p += 1;
      if (isDone(habit, values.get(date))) d += 1;
    }
    done += d;
    planned += p;
    const ratio = p === 0 ? 0 : d / p;
    cells.push({ date, level: ratio === 0 ? 0 : ratio < 0.5 ? 1 : ratio < 1 ? 2 : 3 });
  }
  return { cells, percent: planned ? Math.round((done / planned) * 100) : 0 };
}
