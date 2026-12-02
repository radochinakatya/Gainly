import type { DayKey, Habit } from '../../shared/db/types';
import { addDays, today, WEEKDAY_SHORT } from '../../shared/lib/dates';
import { activityStreak, habitStreak, heatmap, isDone, isScheduled, type HeatCell } from './lib/habits';
import { builtinHabits, logsBetween, userHabits } from './repo';
import { entriesBetween } from '../nutrition/repo';
import { finishedWorkouts } from '../workouts/repo';
import { listMeasurements } from '../progress/repo';

export type HabitRow = { habit: Habit; value: number; done: boolean; scheduled: boolean; streak: number; streakUnit: 'days' | 'weeks'; builtin: boolean };

export type HabitsData = {
  rows: HabitRow[];
  doneCount: number;
  plannedCount: number;
  streak: number;
  heat: HeatCell[];
  percent: number;
};

/** «каждый день» / «пн, ср, пт» / «2 раза в неделю». */
export function scheduleText(h: Habit): string {
  const s = h.schedule;
  if (s.type === 'daily' || (s.type === 'weekdays' && s.days.length === 7)) return 'каждый день';
  if (s.type === 'weekdays') return [...s.days].sort().map((d) => WEEKDAY_SHORT[d].toLowerCase()).join(', ');
  return `${s.times} раза в неделю`;
}

export async function loadHabits(date: DayKey = today()): Promise<HabitsData> {
  const from = addDays(date, -400);
  const [builtin, mine, logs, entries, workouts, measures] = await Promise.all([
    builtinHabits(),
    userHabits(),
    logsBetween(from, date),
    entriesBetween(from, date),
    finishedWorkouts(from, date),
    listMeasurements(),
  ]);
  const values = new Map<string, Map<DayKey, number>>();
  for (const l of logs) values.set(l.habitId, (values.get(l.habitId) ?? new Map()).set(l.date, l.value));
  const all = [...builtin, ...mine];
  const rows: HabitRow[] = all.map((habit) => {
    const v = values.get(habit.id) ?? new Map<DayKey, number>();
    const s = habitStreak(habit, v, date);
    return { habit, value: v.get(date) ?? 0, done: isDone(habit, v.get(date)), scheduled: isScheduled(habit, date), streak: s.count, streakUnit: s.unit, builtin: builtin.includes(habit) };
  });
  const planned = rows.filter((r) => r.scheduled);
  const active = new Set<DayKey>([...logs.filter((l) => l.value > 0).map((l) => l.date), ...entries.map((e) => e.date), ...workouts.map((w) => w.date), ...measures.map((m) => m.date)]);
  const { cells, percent } = heatmap(all.map((habit) => ({ habit, values: values.get(habit.id) ?? new Map() })), date);
  return { rows, doneCount: planned.filter((r) => r.done).length, plannedCount: planned.length, streak: activityStreak(active, date), heat: cells, percent };
}
