import type { DayKey, Exercise, Muscle, PlanDay, TrainingPlan, Workout } from '../../shared/db/types';
import { addDays, today, weekDays, weekdayIndex } from '../../shared/lib/dates';
import { round } from '../../shared/lib/parseNumber';
import { exerciseHistory, isDeloadWeek, nextWeight, planWeekIndex, weightTrend, type SessionStat } from './lib/training';
import { dayForDate, finishedWorkouts, getActivePlan, listExercises, nextDay } from './repo';

export type WeekCell = { date: DayKey; weekday: number; day?: PlanDay; done: boolean; isToday: boolean; future: boolean };

export type WorkoutsData = {
  plan?: TrainingPlan;
  exercises: Exercise[];
  weekIndex: number;
  deload: boolean;
  /** Ближайшая разгрузочная неделя (с единицы), если есть. */
  nextDeload?: number;
  week: WeekCell[];
  doneThisWeek: number;
  plannedThisWeek: number;
  today?: { day: PlanDay; done?: Workout; firstLine?: string };
  next?: { day: PlanDay; date: DayKey };
};

/** Первое упражнение дня и вес, с которого начнём: «присед со штангой, 52,5 кг». */
export function firstExerciseLine(day: PlanDay, exercises: Exercise[], history: Workout[]): string | undefined {
  const item = day.items[0];
  const ex = item && exercises.find((e) => e.id === item.exerciseId);
  if (!item || !ex) return undefined;
  const last = exerciseHistory(history, ex.id).at(-1);
  const weight = last ? nextWeight({ last: last.sets, targetSets: item.sets, repsMax: item.repsMax, step: ex.weightStep }).weight : item.startWeight ?? 0;
  return weight ? `${ex.name.toLowerCase()} ${String(round(weight, 2)).replace('.', ',')} кг` : ex.name.toLowerCase();
}

export async function loadWorkouts(date: DayKey = today()): Promise<WorkoutsData> {
  const [plan, exercises, finished] = await Promise.all([getActivePlan(), listExercises(), finishedWorkouts(addDays(date, -120), date)]);
  const days = weekDays(date);
  const week: WeekCell[] = days.map((d, i) => ({
    date: d,
    weekday: i,
    day: plan?.days.find((x) => x.weekdays.includes(i)),
    done: finished.some((w) => w.date === d),
    isToday: d === date,
    future: d > date,
  }));
  if (!plan) return { exercises, weekIndex: 0, deload: false, week, doneThisWeek: finished.filter((w) => days.includes(w.date)).length, plannedThisWeek: 0 };
  const weekIndex = planWeekIndex(plan, date);
  const planned = week.filter((c) => c.day).length;
  const todayDay = dayForDate(plan, date);
  const nextDeload = plan.deloadWeeks.filter((w) => w > weekIndex + 1).sort((a, b) => a - b)[0];
  return {
    plan,
    exercises,
    weekIndex,
    deload: isDeloadWeek(plan, weekIndex),
    nextDeload,
    week,
    doneThisWeek: week.filter((c) => c.done).length,
    plannedThisWeek: planned,
    today: todayDay ? { day: todayDay, done: finished.find((w) => w.date === date && w.planDayId === todayDay.id), firstLine: firstExerciseLine(todayDay, exercises, finished) } : undefined,
    next: nextDay(plan, date),
  };
}

// ---------- рабочие веса ----------

export type WeightRow = { exercise: Exercise; values: number[]; current: string; delta: number; stalled: boolean; record: boolean; percent: number };

export type WeightsData = { rows: WeightRow[]; avgGrowth: number; records: number; stalled: number; weeks: number };

/** Лучший рабочий вес упражнения до `before` (не включая). */
const bestBefore = (hist: SessionStat[], before?: DayKey) => Math.max(0, ...hist.filter((s) => !before || s.date < before).map((s) => s.weight));

export function buildWeights(workouts: Workout[], exercises: Exercise[], now: DayKey, weeks = 4): WeightsData {
  const since = addDays(now, -7 * weeks);
  const rows: WeightRow[] = [];
  let records = 0;
  for (const ex of exercises) {
    const hist = exerciseHistory(workouts, ex.id);
    if (!hist.length) continue;
    const trend = weightTrend(hist);
    const last = hist.at(-1)!;
    const sameWeight = last.sets.filter((s) => s.weight === last.weight);
    const maxReps = Math.max(...sameWeight.map((s) => s.reps));
    // рекорд: в последней тренировке вес выше прежнего максимума, и она была не позже чем 4 недели назад
    const record = last.date >= since && hist.length > 1 && last.weight > bestBefore(hist, last.date);
    if (record) records += 1;
    rows.push({ exercise: ex, values: trend.values, current: `${String(last.weight).replace('.', ',')} кг × ${maxReps}${record ? ', рекорд' : ''}`, delta: trend.delta, stalled: trend.stalled, record, percent: trend.percent });
  }
  const growing = rows.filter((r) => r.values.length > 1);
  const avg = growing.length ? growing.reduce((t, r) => t + r.percent, 0) / growing.length : 0;
  return { rows, avgGrowth: Math.round(avg), records, stalled: rows.filter((r) => r.stalled).length, weeks };
}

export async function loadWeights(now: DayKey = today()): Promise<WeightsData> {
  const [workouts, exercises] = await Promise.all([finishedWorkouts(), listExercises()]);
  return buildWeights(workouts, exercises, now);
}

// ---------- одно упражнение ----------

export type ExerciseData = {
  exercise: Exercise;
  history: SessionStat[];
  bestWeight: number;
  best1rm: number;
  /** Рост рабочего веса за период (кг) и размер периода в днях. */
  growth: number;
  growthDays: number;
  next?: string;
};

export function buildExerciseData(ex: Exercise, workouts: Workout[], plan?: TrainingPlan): ExerciseData {
  const history = exerciseHistory(workouts, ex.id);
  const first = history[0];
  const last = history.at(-1);
  const item = plan?.days.flatMap((d) => d.items).find((i) => i.exerciseId === ex.id);
  let next: string | undefined;
  if (last && item) {
    const n = nextWeight({ last: last.sets, targetSets: item.sets, repsMax: item.repsMax, step: ex.weightStep });
    const w = String(n.weight).replace('.', ',');
    next = n.bumped ? `${w} кг: все подходы дошли до ${item.repsMax} повторов, прибавляем.` : `${w} кг × ${item.repsMax} во всех ${item.sets} подходах, потом +${String(ex.weightStep).replace('.', ',')} кг.`;
  }
  return {
    exercise: ex,
    history,
    bestWeight: Math.max(0, ...history.map((s) => s.weight)),
    best1rm: Math.max(0, ...history.map((s) => s.best1rm)),
    growth: first && last ? round(last.weight - first.weight, 2) : 0,
    growthDays: first && last ? Math.max(1, Math.round((new Date(last.date).getTime() - new Date(first.date).getTime()) / 86_400_000)) : 0,
    next,
  };
}

export const MUSCLE_GROUPS: { id: Muscle | 'all'; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'legs', label: 'Ноги' },
  { id: 'glutes', label: 'Ягодицы' },
  { id: 'back', label: 'Спина' },
  { id: 'chest', label: 'Грудь' },
  { id: 'shoulders', label: 'Плечи' },
  { id: 'arms', label: 'Руки' },
  { id: 'core', label: 'Пресс' },
];

export { weekdayIndex };
