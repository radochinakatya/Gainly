import type { DayKey, Exercise, ID, RestSettings, Track, TrainingPlan, Workout, WorkoutSet } from '../../../shared/db/types';
import { diffDays } from '../../../shared/lib/dates';
import { round } from '../../../shared/lib/parseNumber';

/** Как считать подход: из поля упражнения или по оборудованию, если старые данные ещё без track. */
export function trackOf(ex: Pick<Exercise, 'equipment' | 'track' | 'id' | 'name'>): Track {
  if (ex.track) return ex.track;
  if (ex.equipment !== 'bodyweight') return 'load';
  if (ex.id === 'ex-plank' || /планк/i.test(ex.name)) return 'time';
  return 'reps';
}

export const workingSets = (sets: WorkoutSet[]) => sets.filter((s) => !s.warmup);

export function formatSet(set: Pick<WorkoutSet, 'weight' | 'reps'>, track: Track): string {
  const n = String(set.reps);
  if (track === 'time') return `${n} сек`;
  if (track === 'reps') return `${n} повт.`;
  return `${String(set.weight).replace('.', ',')} кг × ${n}`;
}

export function formatSets(sets: Pick<WorkoutSet, 'weight' | 'reps'>[], track: Track): string {
  if (!sets.length) return '';
  if (track === 'load') {
    const w = Math.max(...sets.map((s) => s.weight));
    const same = sets.filter((s) => s.weight === w);
    return `${String(w).replace('.', ',')} кг × ${same.map((s) => s.reps).join(', ')}`;
  }
  return `${sets.map((s) => s.reps).join(', ')} ${track === 'time' ? 'сек' : 'повт.'}`;
}

/** Оценка максимума на 1 раз по Эпли: w × (1 + повторы / 30). 55 × 6 ≈ 66. */
export const e1rm = (weight: number, reps: number) => weight * (1 + reps / 30);

/** Максимум на 1 раз для показа: округляем вниз, чтобы не обещать лишнего. */
export const e1rmLabel = (v: number) => Math.floor(v);

export const tonnage = (sets: Pick<WorkoutSet, 'weight' | 'reps'>[]) => sets.reduce((t, s) => t + s.weight * s.reps, 0);

export const roundToStep = (value: number, step: number) => (step > 0 ? Math.round(value / step) * step : value);

export type SetPlan = { weight: number; reps: number };

/**
 * Прогрессия по ТЗ: закрыла все подходы на верхней границе повторов — прибавляем шаг веса
 * (2,5 кг на штанге и тренажёрах, 1 кг на гантелях), иначе вес остаётся.
 */
export function nextWeight(args: { last: SetPlan[]; targetSets: number; repsMax: number; step: number }): { weight: number; bumped: boolean } {
  const { last, targetSets, repsMax, step } = args;
  if (!last.length) return { weight: 0, bumped: false };
  const weight = Math.max(...last.map((s) => s.weight));
  const atWeight = last.filter((s) => s.weight === weight);
  const closed = atWeight.length >= targetSets && atWeight.every((s) => s.reps >= repsMax);
  return closed && step > 0 ? { weight: round(weight + step, 2), bumped: true } : { weight, bumped: false };
}

/** Следующая цель: для своего веса и времени растут повторы или секунды, а не килограммы. */
export function nextTarget(args: { last: SetPlan[]; targetSets: number; repsMax: number; step: number; track: Track; hold?: boolean }): { weight: number; reps: number; bumped: boolean } {
  const { last, targetSets, repsMax, step, track, hold } = args;
  if (!last.length) return { weight: 0, reps: 0, bumped: false };
  if (track === 'load') {
    const n = nextWeight({ last, targetSets, repsMax, step });
    if (hold) return { weight: Math.max(...last.map((s) => s.weight)), reps: repsMax, bumped: false };
    return { ...n, reps: repsMax };
  }
  const closed = last.length >= targetSets && last.every((s) => s.reps >= repsMax);
  const best = Math.max(...last.map((s) => s.reps));
  if (hold || !closed) return { weight: 0, reps: best, bumped: false };
  const bump = track === 'time' ? 5 : 1;
  return { weight: 0, reps: best + bump, bumped: true };
}

/** Сколько последних тренировок подряд отмечены как тяжёлые. Записи веса не считаются. */
export function hardStreak(workouts: Workout[]): number {
  const list = workouts.filter((w) => w.finishedAt && w.kind !== 'log').sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));
  let n = 0;
  for (const w of list) {
    if (w.feeling === 'hard') n += 1;
    else break;
  }
  return n;
}

/** Номер недели плана с нуля: 0 — первая неделя. */
export const planWeekIndex = (plan: Pick<TrainingPlan, 'createdAt'>, date: DayKey): number => {
  const start = plan.createdAt.slice(0, 10);
  return Math.max(0, Math.floor(diffDays(start, date) / 7));
};

/** В ТЗ разгрузочные недели считаются с единицы: «недели 4 и 8». */
export const isDeloadWeek = (plan: Pick<TrainingPlan, 'deloadWeeks'>, weekIndex: number) => plan.deloadWeeks.includes(weekIndex + 1);

/** Разгрузка: веса × 0,8, округлённые до шага. */
export const deloadWeight = (weight: number, step: number) => roundToStep(weight * 0.8, step || 0.5);

/** Время отдыха: своё у упражнения → базовое/остальные по умолчанию. */
export function restFor(ex: Pick<Exercise, 'id' | 'compound' | 'restSec' | 'custom'>, s: Pick<RestSettings, 'compound' | 'isolation' | 'custom'>): number {
  return s.custom[ex.id] ?? (ex.custom ? ex.restSec : ex.compound ? s.compound : s.isolation);
}

export type SessionStat = { workoutId: ID; date: DayKey; sets: WorkoutSet[]; weight: number; best1rm: number };

/** История упражнения: по тренировкам, старые сверху. Рабочий вес — максимальный в тренировке. */
export function exerciseHistory(workouts: Workout[], exerciseId: ID): SessionStat[] {
  return workouts
    .filter((w) => w.finishedAt)
    .map((w) => {
      const sets = workingSets(w.sets.filter((s) => s.exerciseId === exerciseId));
      return {
        workoutId: w.id,
        date: w.date,
        sets,
        weight: sets.length ? Math.max(...sets.map((s) => s.weight)) : 0,
        best1rm: sets.length ? Math.max(...sets.map((s) => e1rm(s.weight, s.reps))) : 0,
      };
    })
    .filter((s) => s.sets.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type RecordInfo = { exerciseId: ID; kind: 'weight' | 'reps'; weight: number; reps: number; delta: number };

/**
 * Рекорды тренировки относительно прошлых: «рекорд веса» (максимум вырос)
 * и «рекорд повторов на этом весе». Первое выполнение упражнения рекордом не считается.
 */
export function detectRecords(previous: Workout[], current: WorkoutSet[]): RecordInfo[] {
  const out: RecordInfo[] = [];
  const work = workingSets(current);
  const ids = [...new Set(work.map((s) => s.exerciseId))];
  for (const id of ids) {
    const before = previous.filter((w) => w.finishedAt).flatMap((w) => workingSets(w.sets.filter((s) => s.exerciseId === id)));
    if (!before.length) continue;
    const now = work.filter((s) => s.exerciseId === id);
    const prevMax = Math.max(...before.map((s) => s.weight));
    const best = now.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a));
    if (best.weight > prevMax) {
      out.push({ exerciseId: id, kind: 'weight', weight: best.weight, reps: best.reps, delta: round(best.weight - prevMax, 2) });
      continue;
    }
    let bestReps: RecordInfo | undefined;
    for (const s of now) {
      const same = before.filter((b) => b.weight === s.weight);
      if (!same.length) continue;
      const prev = Math.max(...same.map((b) => b.reps));
      if (s.reps > prev && (!bestReps || s.weight > bestReps.weight)) bestReps = { exerciseId: id, kind: 'reps', weight: s.weight, reps: s.reps, delta: s.reps - prev };
    }
    if (bestReps) out.push(bestReps);
  }
  return out;
}

/** Рабочие веса: рост по упражнению между первой и последней тренировкой периода. */
export function weightTrend(history: SessionStat[], limit = 6, track: Track = 'load') {
  const recent = history.slice(-limit);
  const values = recent.map((s) => (track === 'load' ? s.weight : Math.max(0, ...s.sets.map((x) => x.reps))));
  const first = values[0] ?? 0;
  const last = values.at(-1) ?? 0;
  const delta = round(last - first, 2);
  return { values, delta, stalled: recent.length >= 3 && delta === 0, percent: first > 0 ? ((last - first) / first) * 100 : 0 };
}

/** «50 × 8 · 55 × 6 · 52,5 × 8» → пары для показа. */
export const setsLine = (sets: Pick<WorkoutSet, 'weight' | 'reps'>[]) => sets.map((s) => ({ weight: s.weight, reps: s.reps }));
