import { getAppSettings } from '../../shared/db/meta';
import type { DayKey, Habit, Macros, Measurement, Nutrients, TrainingPlan, Workout , Meal, Profile } from '../../shared/db/types';
import { addDays, diffDays, today, weekDays } from '../../shared/lib/dates';
import { totalOf } from '../../shared/lib/macros';
import { activityStreak, isDone, isScheduled, STEPS_ID, WATER_ID } from '../habits/lib/habits';
import { builtinHabits, logsBetween, userHabits } from '../habits/repo';
import { allProducts, entriesBetween, entriesForDay, productItem, recentItems } from '../nutrition/repo';
import { proteinHint, type ProteinHint } from '../nutrition/lib/hint';
import { mealByHour, type FoodItem } from '../nutrition/types';
import { getProfile, normFor } from '../profile/repo';
import { listMeasurements, latestOf } from '../progress/repo';
import { dayForDate, finishedWorkouts, getActivePlan } from '../workouts/repo';

export type TodayWorkout = { planDayId: string; title: string; time?: string; count: number; doneToday: boolean; workoutId?: string };

export type TodayData = {
  profile: Profile | null;
  norm: Macros;
  eaten: Nutrients;
  /** Приём пищи, который сейчас предлагаем добавить (по времени суток). */
  meal: Meal;
  mealEmpty: boolean;
  water: number;
  waterGoal: number;
  steps: number;
  stepsGoal: number;
  weekSteps: number[];
  weight?: number;
  weightDelta?: number;
  lastMeasureDate?: DayKey;
  workout?: TodayWorkout;
  streak: number;
  habitsDone: number;
  habitsTotal: number;
  hint?: ProteinHint;
};

/** Фиксированный перечень продуктов-«добивок», когда истории питания ещё нет. */
const FALLBACK_HINT = ['Творог 5%', 'Йогурт греческий 2%', 'Куриная грудка запечённая', 'Яйцо куриное', 'Тунец консервированный в соку'];

export async function hintCandidates(): Promise<FoodItem[]> {
  const recent = (await recentItems(undefined, 20)).items;
  const all = await allProducts();
  const base = FALLBACK_HINT.map((n) => all.find((p) => p.name === n)).filter((p): p is NonNullable<typeof p> => !!p).map(productItem);
  return [...recent, ...base];
}

async function activeDays(until: DayKey): Promise<Set<DayKey>> {
  const from = addDays(until, -400);
  const [entries, logs, workouts, measures] = await Promise.all([entriesBetween(from, until), logsBetween(from, until), finishedWorkouts(from, until), listMeasurements()]);
  const set = new Set<DayKey>();
  for (const e of entries) set.add(e.date);
  for (const l of logs) if (l.value > 0) set.add(l.date);
  for (const w of workouts) set.add(w.date);
  for (const m of measures) set.add(m.date);
  return set;
}

/** Рост веса за последние 7 дней: сравниваем с замером недельной давности или самым ранним в этом окне. */
export function weightDelta(list: Measurement[], now: DayKey): number | undefined {
  const w = list.filter((m) => m.weightKg != null);
  if (w.length < 2) return undefined;
  const last = w[w.length - 1];
  const from = addDays(last.date, -7);
  const base = [...w].reverse().find((m) => m.date <= from) ?? w.find((m) => diffDays(m.date, last.date) <= 7 && m.date !== last.date);
  if (!base || base.date === last.date) return undefined;
  void now;
  return Math.round((last.weightKg! - base.weightKg!) * 10) / 10;
}

export function todayWorkout(plan: TrainingPlan | undefined, finished: Workout[], date: DayKey): TodayWorkout | undefined {
  if (!plan) return undefined;
  const day = dayForDate(plan, date);
  if (!day) return undefined;
  const done = finished.find((w) => w.date === date && w.planDayId === day.id);
  return { planDayId: day.id, title: day.title, time: day.time, count: day.items.length, doneToday: !!done, workoutId: done?.id };
}

/** Сколько привычек запланировано на день и сколько закрыто. */
export function habitProgress(habits: Habit[], values: Map<string, Map<DayKey, number>>, date: DayKey) {
  const planned = habits.filter((h) => isScheduled(h, date));
  return { total: planned.length, done: planned.filter((h) => isDone(h, values.get(h.id)?.get(date))).length };
}

export async function loadToday(date: DayKey = today(), now = new Date()): Promise<TodayData> {
  const [profile, measures, entries, settings, builtin, mine, plan, finished] = await Promise.all([
    getProfile(),
    listMeasurements(),
    entriesForDay(date),
    getAppSettings(),
    builtinHabits(),
    userHabits(),
    getActivePlan(),
    finishedWorkouts(addDays(date, -60), date),
  ]);
  const weight = latestOf(measures, 'weightKg');
  const norm = profile ? normFor(profile, weight?.value ?? 60, now) : { kcal: 2000, protein: 100, fat: 60, carbs: 250 };
  const eaten = totalOf(entries);

  const week = weekDays(date);
  const logs = await logsBetween(week[0], week[6]);
  const val = (id: string, d: DayKey) => logs.find((l) => l.habitId === id && l.date === d)?.value ?? 0;
  const values = new Map<string, Map<DayKey, number>>();
  for (const l of logs) values.set(l.habitId, (values.get(l.habitId) ?? new Map()).set(l.date, l.value));
  const hp = habitProgress([...builtin, ...mine], values, date);

  const meal = mealByHour(now.getHours());
  const missing = Math.max(0, norm.protein - eaten.protein);
  const remaining = Math.max(0, norm.kcal - eaten.kcal);
  const hint = missing > 0 ? proteinHint(missing, remaining, await hintCandidates()) : undefined;

  return {
    profile,
    norm,
    eaten,
    meal,
    mealEmpty: !entries.some((e) => e.meal === meal),
    water: val(WATER_ID, date),
    waterGoal: settings.waterGoal,
    steps: val(STEPS_ID, date),
    stepsGoal: settings.stepsGoal,
    weekSteps: week.map((d) => val(STEPS_ID, d)),
    weight: weight?.value,
    weightDelta: weightDelta(measures, date),
    lastMeasureDate: weight?.date,
    workout: todayWorkout(plan, finished, date),
    streak: activityStreak(await activeDays(date), date),
    habitsDone: hp.done,
    habitsTotal: hp.total,
    hint,
  };
}
