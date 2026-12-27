import type { DayKey, Macros, Measurement, Workout } from '../../shared/db/types';
import { addDays, diffDays, monthDays, today, weekDays } from '../../shared/lib/dates';
import { round } from '../../shared/lib/parseNumber';
import { totalOf } from '../../shared/lib/macros';
import { STEPS_ID } from '../habits/lib/habits';
import { logsBetween } from '../habits/repo';
import { entriesBetween } from '../nutrition/repo';
import { getProfile, normFor } from '../profile/repo';
import { buildWeights } from '../workouts/data';
import { detectRecords , planWeekIndex } from '../workouts/lib/training';
import { dayForDate, finishedWorkouts, getActivePlan, listExercises } from '../workouts/repo';
import { latestOf, listMeasurements } from './repo';

export type DayKcal = { date: DayKey; kcal: number; protein: number; has: boolean; future: boolean; isToday: boolean };

export type WeekStats = {
  start: DayKey;
  end: DayKey;
  days: DayKcal[];
  norm: Macros;
  inNorm: number;
  logged: number;
  workoutsDone: number;
  workoutsPlanned: number;
  nextWorkout?: string;
  weightGrowth: number;
  records: number;
  proteinDays: number;
  stepsAvg: number;
  stepsDelta: number;
};

/** День «в норме по калориям», если съедено от 90% до 110% нормы. */
export const inCalorieNorm = (kcal: number, norm: number) => kcal >= norm * 0.9 && kcal <= norm * 1.1;

/** Сколько рекордов набрано за всё время: каждая тренировка сверяется со всеми предыдущими. */
export function countRecords(workouts: Workout[]): number {
  const sorted = [...workouts].filter((w) => w.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return sorted.reduce((t, w, i) => t + detectRecords(sorted.slice(0, i), w.sets).length, 0);
}

export async function loadWeek(date: DayKey = today()): Promise<WeekStats> {
  const week = weekDays(date);
  const prev = weekDays(addDays(date, -7));
  const [profile, measures, entries, logs, workouts, plan, exercises] = await Promise.all([
    getProfile(),
    listMeasurements(),
    entriesBetween(week[0], week[6]),
    logsBetween(prev[0], week[6]),
    finishedWorkouts(addDays(date, -120), date),
    getActivePlan(),
    listExercises(),
  ]);
  const weight = latestOf(measures, 'weightKg')?.value ?? 60;
  const norm = profile ? normFor(profile, weight) : { kcal: 2000, protein: 100, fat: 60, carbs: 250 };
  const days: DayKcal[] = week.map((d) => {
    const list = entries.filter((e) => e.date === d);
    const t = totalOf(list);
    return { date: d, kcal: t.kcal, protein: t.protein, has: list.length > 0, future: d > date, isToday: d === date };
  });
  const closed = days.filter((d) => d.has && !d.isToday);
  const counted = days.filter((d) => d.has && (!d.isToday || d.kcal >= norm.kcal * 0.9));
  const inNorm = counted.filter((d) => inCalorieNorm(d.kcal, norm.kcal)).length;

  const planned = plan ? week.filter((d) => dayForDate(plan, d)).length : 0;
  const done = workouts.filter((w) => week.includes(w.date) && w.kind !== 'log').length;
  const left = plan ? week.filter((d) => d >= date && dayForDate(plan, d) && !workouts.some((w) => w.date === d && w.kind !== 'log')) : [];
  const nextDay = left[0] ? dayForDate(plan!, left[0]) : undefined;

  const wData = buildWeights(workouts, exercises, date, 4);
  const stepsOf = (ds: DayKey[]) => {
    const v = ds.map((d) => logs.find((l) => l.habitId === STEPS_ID && l.date === d)?.value ?? 0).filter((x) => x > 0);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  const stepsAvg = stepsOf(week);

  return {
    start: week[0],
    end: week[6],
    days,
    norm,
    inNorm,
    logged: counted.length,
    workoutsDone: done,
    workoutsPlanned: planned,
    nextWorkout: nextDay ? `${left[0] === date ? 'Сегодня' : 'Дальше'} в ${nextDay.time ?? '—'}`.replace('в —', '') : planned && done >= planned ? 'Все выполнены' : undefined,
    weightGrowth: wData.avgGrowth,
    records: wData.records,
    proteinDays: closed.filter((d) => d.protein >= norm.protein * 0.95).length,
    stepsAvg: Math.round(stepsAvg),
    stepsDelta: Math.round(stepsAvg - stepsOf(prev)),
  };
}

export type MonthStats = {
  start: DayKey;
  end: DayKey;
  inNorm: number;
  logged: number;
  proteinDays: number;
  workoutsDone: number;
  stepsAvg: number;
};

export async function loadMonth(date: DayKey = today()): Promise<MonthStats> {
  const days = monthDays(date);
  const [profile, measures, entries, logs, workouts] = await Promise.all([
    getProfile(),
    listMeasurements(),
    entriesBetween(days[0], days[days.length - 1]),
    logsBetween(days[0], days[days.length - 1]),
    finishedWorkouts(days[0], date),
  ]);
  const weight = latestOf(measures, 'weightKg')?.value ?? 60;
  const norm = profile ? normFor(profile, weight) : { kcal: 2000, protein: 100, fat: 60, carbs: 250 };
  const rows = days.map((d) => {
    const list = entries.filter((e) => e.date === d);
    const t = totalOf(list);
    return { date: d, kcal: t.kcal, protein: t.protein, has: list.length > 0, isToday: d === date };
  });
  const counted = rows.filter((d) => d.has && (!d.isToday || d.kcal >= norm.kcal * 0.9));
  const closed = rows.filter((d) => d.has && !d.isToday);
  const steps = days.map((d) => logs.find((l) => l.habitId === STEPS_ID && l.date === d)?.value ?? 0).filter((x) => x > 0);
  return {
    start: days[0],
    end: days[days.length - 1],
    inNorm: counted.filter((d) => inCalorieNorm(d.kcal, norm.kcal)).length,
    logged: counted.length,
    proteinDays: closed.filter((d) => d.protein >= norm.protein * 0.95).length,
    workoutsDone: workouts.filter((w) => w.kind !== 'log').length,
    stepsAvg: steps.length ? Math.round(steps.reduce((a, b) => a + b, 0) / steps.length) : 0,
  };
}

export function monthDiffers(week: WeekStats, month: MonthStats): boolean {
  return week.inNorm !== month.inNorm || week.logged !== month.logged || week.proteinDays !== month.proteinDays || week.workoutsDone !== month.workoutsDone || week.stepsAvg !== month.stepsAvg;
}

// ---------- замеры ----------

export type BodyData = {
  weights: { date: DayKey; value: number }[];
  latest?: { value: number; date: DayKey };
  monthDelta?: number;
  circ: { key: 'waistCm' | 'hipsCm' | 'chestCm'; name: string; value: number; delta?: number }[];
};

export function buildBody(list: Measurement[], now: DayKey): BodyData {
  const weights = list.filter((m) => m.weightKg != null).map((m) => ({ date: m.date, value: m.weightKg! }));
  const latest = weights.at(-1);
  const monthAgo = latest ? [...weights].reverse().find((w) => diffDays(w.date, latest.date) >= 28) ?? (weights.length > 1 ? weights[0] : undefined) : undefined;
  const circ = (['waistCm', 'hipsCm', 'chestCm'] as const)
    .map((key) => {
      const rows = list.filter((m) => m[key] != null);
      const last = rows.at(-1);
      const before = rows.at(-2);
      return last ? { key, name: { waistCm: 'Талия', hipsCm: 'Бёдра', chestCm: 'Грудь' }[key], value: last[key]!, delta: before ? round(last[key]! - before[key]!, 1) : undefined } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  void now;
  return { weights: weights.slice(-8), latest, monthDelta: latest && monthAgo && monthAgo.date !== latest.date ? round(latest.value - monthAgo.value, 1) : undefined, circ };
}

export async function loadBody(date: DayKey = today()): Promise<BodyData> {
  return buildBody(await listMeasurements(), date);
}

// ---------- достижения ----------

export type Achievement = { id: string; title: string; value: number; goal: number; unit: string; tint: 'food' | 'trainingSoft' | 'bodySoft' | 'pink'; ink: 'foodInk' | 'trainingInk' | 'bodyInk' | 'accentInk'; icon: 'fire' | 'barbell' | 'trend' | 'scales'; earned: boolean };

export function buildAchievements(a: { activeDays30: number; workouts: number; records: number; measurements: number; proteinStreak: number }): { cards: Achievement[]; earned: string[] } {
  const cards: Achievement[] = [
    { id: 'streak', title: 'Месяц без пропусков', value: Math.min(a.activeDays30, 30), goal: 30, unit: 'из 30 дней', tint: 'food', ink: 'foodInk', icon: 'fire', earned: a.activeDays30 >= 30 },
    { id: 'gym', title: 'Директор зала', value: Math.min(a.workouts, 48), goal: 48, unit: 'из 48 тренировок', tint: 'trainingSoft', ink: 'trainingInk', icon: 'barbell', earned: a.workouts >= 48 },
    { id: 'records', title: 'Рекордсменка', value: Math.min(a.records, 20), goal: 20, unit: 'из 20 рекордов', tint: 'bodySoft', ink: 'bodyInk', icon: 'trend', earned: a.records >= 20 },
    { id: 'body', title: 'Архитектор тела', value: Math.min(a.measurements, 12), goal: 12, unit: 'из 12 замеров', tint: 'pink', ink: 'accentInk', icon: 'scales', earned: a.measurements >= 12 },
  ];
  const small: [boolean, string][] = [
    [a.workouts >= 1, 'Первая тренировка'],
    [a.measurements >= 1, 'Первый замер'],
    [a.proteinStreak >= 7, 'Неделя белка'],
    [a.records >= 1, 'Первый рекорд'],
  ];
  return { cards, earned: [...small.filter(([ok]) => ok).map(([, n]) => n), ...cards.filter((c) => c.earned).map((c) => c.title)] };
}

export async function loadAchievements(date: DayKey = today()) {
  const [profile, measures, entries, logs, workouts] = await Promise.all([getProfile(), listMeasurements(), entriesBetween(addDays(date, -60), date), logsBetween(addDays(date, -30), date), finishedWorkouts()]);
  const weight = latestOf(measures, 'weightKg')?.value ?? 60;
  const norm = profile ? normFor(profile, weight) : { kcal: 2000, protein: 100, fat: 60, carbs: 250 };
  const active = new Set<DayKey>([...entries.map((e) => e.date), ...logs.filter((l) => l.value > 0).map((l) => l.date), ...workouts.map((w) => w.date), ...measures.map((m) => m.date)]);
  const activeDays30 = Array.from({ length: 30 }, (_, i) => addDays(date, -i)).filter((d) => active.has(d)).length;
  // «Неделя белка»: 7 дней подряд с нормой белка
  let proteinStreak = 0;
  for (let i = 1; i <= 60; i++) {
    const d = addDays(date, -i);
    const p = totalOf(entries.filter((e) => e.date === d)).protein;
    if (p >= norm.protein * 0.95) proteinStreak += 1;
    else break;
  }
  return buildAchievements({ activeDays30, workouts: workouts.length, records: countRecords(workouts), measurements: measures.length, proteinStreak });
}

export { planWeekIndex };
