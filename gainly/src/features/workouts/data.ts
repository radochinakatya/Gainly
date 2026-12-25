import type { DayKey, Exercise, Muscle, PlanDay, TrainingPlan, Workout } from '../../shared/db/types';
import { addDays, today, weekDays, weekdayIndex } from '../../shared/lib/dates';
import { round } from '../../shared/lib/parseNumber';
import { exerciseHistory, formatSets, hardStreak, isDeloadWeek, nextTarget, planWeekIndex, trackOf, weightTrend, type SessionStat } from './lib/training';
import { dayForDate, finishedWorkouts, getActivePlan, isSkipped, listExercises, nextDay } from './repo';

export type WeekCell = {
  date: DayKey;
  weekday: number;
  day?: PlanDay;
  done: boolean;
  isToday: boolean;
  future: boolean;
  skipped: boolean;
  missed: boolean;
  workout?: Workout;
};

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
  missed?: WeekCell;
  history: Workout[];
  hardStreak: number;
};

/** Первое упражнение дня и цель, с которой начнём. */
export function firstExerciseLine(day: PlanDay, exercises: Exercise[], history: Workout[]): string | undefined {
  const item = day.items[0];
  const ex = item && exercises.find((e) => e.id === item.exerciseId);
  if (!item || !ex) return undefined;
  const last = exerciseHistory(history, ex.id).at(-1);
  const track = trackOf(ex);
  if (!last) {
    if (track === 'load' && item.startWeight) return `${ex.name.toLowerCase()} ${String(round(item.startWeight, 2)).replace('.', ',')} кг`;
    return ex.name.toLowerCase();
  }
  const next = nextTarget({ last: last.sets, targetSets: item.sets, repsMax: item.repsMax, step: ex.weightStep, track });
  if (track === 'load') return next.weight ? `${ex.name.toLowerCase()} ${String(round(next.weight, 2)).replace('.', ',')} кг` : ex.name.toLowerCase();
  const reps = next.bumped ? next.reps : Math.max(...last.sets.map((s) => s.reps));
  return `${ex.name.toLowerCase()} ${reps} ${track === 'time' ? 'сек' : 'повт.'}`;
}

export async function loadWorkouts(date: DayKey = today()): Promise<WorkoutsData> {
  const [plan, exercises, finished] = await Promise.all([getActivePlan(), listExercises(), finishedWorkouts(addDays(date, -120), date)]);
  const days = weekDays(date);
  const week: WeekCell[] = days.map((d, i) => {
    const day = plan ? dayForDate(plan, d) : undefined;
    const workout = finished.find((w) => w.date === d && w.kind !== 'log');
    const skipped = plan ? isSkipped(plan, d) : false;
    const missed = !!day && d < date && !workout && !skipped;
    return { date: d, weekday: i, day, done: !!workout, isToday: d === date, future: d > date, skipped, missed, workout };
  });
  const history = finished.filter((w) => w.kind !== 'log').slice(0, 8);
  const streak = hardStreak(finished);
  if (!plan) return { exercises, weekIndex: 0, deload: false, week, doneThisWeek: week.filter((c) => c.done).length, plannedThisWeek: 0, history, hardStreak: streak };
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
    missed: week.find((c) => c.missed),
    history,
    hardStreak: streak,
  };
}

// ---------- рабочие веса ----------

export type WeightRow = { exercise: Exercise; values: number[]; current: string; delta: number; stalled: boolean; record: boolean; percent: number; unit: string };

export type WeightsData = { rows: WeightRow[]; avgGrowth: number; records: number; stalled: number; weeks: number };

/** Лучший рабочий вес упражнения до `before` (не включая). */
const bestBefore = (hist: SessionStat[], before?: DayKey) => Math.max(0, ...hist.filter((s) => !before || s.date < before).map((s) => s.weight));
const bestRepsBefore = (hist: SessionStat[], before?: DayKey) => Math.max(0, ...hist.filter((s) => !before || s.date < before).flatMap((s) => s.sets.map((x) => x.reps)));

export function buildWeights(workouts: Workout[], exercises: Exercise[], now: DayKey, weeks = 4): WeightsData {
  const since = addDays(now, -7 * weeks);
  const rows: WeightRow[] = [];
  let records = 0;
  for (const ex of exercises) {
    const hist = exerciseHistory(workouts, ex.id);
    if (!hist.length) continue;
    const track = trackOf(ex);
    const trend = weightTrend(hist, 6, track);
    const last = hist.at(-1)!;
    const record =
      last.date >= since &&
      hist.length > 1 &&
      (track === 'load' ? last.weight > bestBefore(hist, last.date) : Math.max(...last.sets.map((s) => s.reps)) > bestRepsBefore(hist, last.date));
    if (record) records += 1;
    const current = `${formatSets(last.sets, track)}${record ? ', рекорд' : ''}`;
    rows.push({
      exercise: ex,
      values: trend.values,
      current,
      delta: trend.delta,
      stalled: trend.stalled,
      record,
      percent: trend.percent,
      unit: track === 'load' ? 'кг' : track === 'time' ? 'сек' : 'повт.',
    });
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
  bestReps: number;
  /** Рост рабочего веса за период (кг) и размер периода в днях. */
  growth: number;
  growthDays: number;
  next?: string;
};

export function buildExerciseData(ex: Exercise, workouts: Workout[], plan?: TrainingPlan): ExerciseData {
  const history = exerciseHistory(workouts, ex.id);
  const first = history[0];
  const last = history.at(-1);
  const track = trackOf(ex);
  const item = plan?.days.flatMap((d) => d.items).find((i) => i.exerciseId === ex.id);
  let next: string | undefined;
  if (last && item) {
    const n = nextTarget({ last: last.sets, targetSets: item.sets, repsMax: item.repsMax, step: ex.weightStep, track });
    if (track === 'load') {
      const w = String(n.weight).replace('.', ',');
      next = n.bumped ? `${w} кг: все подходы дошли до ${item.repsMax} повторов, прибавляем.` : `${w} кг × ${item.repsMax} во всех ${item.sets} подходах, потом +${String(ex.weightStep).replace('.', ',')} кг.`;
    } else {
      const unit = track === 'time' ? 'сек' : 'повт.';
      next = n.bumped ? `${n.reps} ${unit}: верх диапазона закрыт, прибавляем.` : `${item.repsMax} ${unit} во всех ${item.sets} подходах, потом прибавим.`;
    }
  }
  const firstVal = first ? (track === 'load' ? first.weight : Math.max(...first.sets.map((s) => s.reps))) : 0;
  const lastVal = last ? (track === 'load' ? last.weight : Math.max(...last.sets.map((s) => s.reps))) : 0;
  return {
    exercise: ex,
    history,
    bestWeight: Math.max(0, ...history.map((s) => s.weight)),
    best1rm: Math.max(0, ...history.map((s) => s.best1rm)),
    bestReps: Math.max(0, ...history.flatMap((s) => s.sets.map((x) => x.reps))),
    growth: first && last ? round(lastVal - firstVal, 2) : 0,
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
