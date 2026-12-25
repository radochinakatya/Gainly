import { getStore } from '../../shared/db/store';
import type { DayKey, Exercise, PlanDay, PlanOverride, Track, TrainingPlan, Workout } from '../../shared/db/types';
import { addDays, today, weekDays, weekdayIndex } from '../../shared/lib/dates';
import { uid } from '../../shared/lib/id';

export async function listExercises() {
  return (await getStore()).query<Exercise>('exercises', { orderBy: 'name' });
}
export async function getExercise(id: string) {
  return (await getStore()).get<Exercise>('exercises', id);
}
export async function saveExercise(e: Exercise) {
  await (await getStore()).put('exercises', e);
}
export async function createExercise(e: Pick<Exercise, 'name' | 'muscle' | 'equipment'> & { track?: Track }): Promise<Exercise> {
  const track = e.track ?? (e.equipment === 'bodyweight' ? 'reps' : 'load');
  const ex: Exercise = { ...e, id: uid(), restSec: 90, weightStep: e.equipment === 'dumbbell' ? 1 : e.equipment === 'bodyweight' ? 0 : 2.5, custom: true, track };
  await saveExercise(ex);
  return ex;
}

// ---------- план ----------

export async function getActivePlan(): Promise<TrainingPlan | undefined> {
  return (await (await getStore()).query<TrainingPlan>('plans', { eq: { active: true }, limit: 1 }))[0];
}
export async function getPlan(id: string) {
  return (await getStore()).get<TrainingPlan>('plans', id);
}

/** Делает план активным; предыдущие остаются в архиве. */
export async function activatePlan(plan: TrainingPlan) {
  const store = await getStore();
  for (const p of await store.query<TrainingPlan>('plans', { eq: { active: true } })) {
    if (p.id !== plan.id) await store.put('plans', { ...p, active: false });
  }
  await store.put('plans', { ...plan, active: true });
}
export async function savePlan(plan: TrainingPlan) {
  await (await getStore()).put('plans', plan);
}

export async function saveExercises(list: Exercise[]) {
  if (list.length) await (await getStore()).putMany('exercises', list);
}

export const blankDay = (title: string): PlanDay => ({ id: uid(), title, weekdays: [], time: '18:30', items: [] });

/** Пустой ручной план с одним днём: чтобы можно было начать без ИИ. */
export function emptyPlan(): TrainingPlan {
  return {
    id: uid(),
    createdAt: new Date().toISOString(),
    source: 'manual',
    goal: 'maintain',
    weeks: 8,
    deloadWeeks: [4, 8],
    rationale: '',
    days: [{ id: uid(), title: 'Тренировка 1', weekdays: [], time: '18:30', items: [] }],
    active: true,
  };
}

const upsertOverride = (list: PlanOverride[] | undefined, next: PlanOverride): PlanOverride[] => [...(list ?? []).filter((o) => o.date !== next.date), next];

export const overrideOn = (plan: TrainingPlan, date: DayKey) => plan.overrides?.find((o) => o.date === date);

export const isSkipped = (plan: TrainingPlan, date: DayKey) => !!overrideOn(plan, date)?.skipped;

/** День плана на дату: сначала перенос или пропуск, иначе обычное расписание недели. */
export const dayForDate = (plan: TrainingPlan, date: DayKey): PlanDay | undefined => {
  const o = overrideOn(plan, date);
  if (o) {
    if (o.skipped || !o.planDayId) return undefined;
    return plan.days.find((d) => d.id === o.planDayId);
  }
  return plan.days.find((d) => d.weekdays.includes(weekdayIndex(date)));
};

/** Ближайший день плана после даты (не включая её). */
export function nextDay(plan: TrainingPlan, date: DayKey): { day: PlanDay; date: DayKey } | undefined {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(date, i);
    const day = dayForDate(plan, d);
    if (day) return { day, date: d };
  }
  return undefined;
}

/** Пропустить запланированный день: клетка недели остаётся спокойной пометкой, без долга. */
export function skipPlanDate(plan: TrainingPlan, date: DayKey): TrainingPlan {
  const day = dayForDate(plan, date);
  return { ...plan, overrides: upsertOverride(plan.overrides, { date, planDayId: day?.id ?? null, skipped: true }) };
}

/** Поставить день плана на другую дату. Исходный день становится пропуском, целевой — этой тренировкой. */
export function movePlanDate(plan: TrainingPlan, from: DayKey, to: DayKey): TrainingPlan {
  const day = dayForDate(plan, from);
  if (!day || from === to) return plan;
  let overrides = upsertOverride(plan.overrides, { date: from, planDayId: day.id, skipped: true });
  overrides = upsertOverride(overrides, { date: to, planDayId: day.id });
  return { ...plan, overrides };
}

/**
 * Сдвинуть оставшиеся тренировки недели на день позже, начиная с пропущенной даты.
 * Пропущенный слот становится отдыхом. Если воскресенье уже занято, последняя тренировка остаётся доступной из списка дней.
 */
export function shiftWeekFrom(plan: TrainingPlan, from: DayKey): TrainingPlan {
  const week = weekDays(from);
  const fromIdx = week.indexOf(from);
  if (fromIdx < 0) return plan;
  const assigned = week.map((d) => dayForDate(plan, d));
  const remaining = assigned.slice(fromIdx).filter((d): d is PlanDay => !!d);
  const next: (PlanDay | undefined)[] = assigned.slice();
  for (let i = fromIdx; i < 7; i++) next[i] = undefined;
  remaining.forEach((day, j) => {
    const target = fromIdx + 1 + j;
    if (target <= 6 && !next[target]) next[target] = day;
  });
  let overrides = plan.overrides ?? [];
  for (let i = fromIdx; i < 7; i++) {
    const day = next[i];
    overrides = upsertOverride(overrides, day ? { date: week[i], planDayId: day.id } : { date: week[i], planDayId: assigned[i]?.id ?? remaining[0]?.id ?? null, skipped: true });
  }
  return { ...plan, overrides };
}

// ---------- тренировки ----------

export async function getWorkout(id: string) {
  return (await getStore()).get<Workout>('workouts', id);
}
export async function saveWorkout(w: Workout) {
  await (await getStore()).put('workouts', w);
}

/** Ручная запись рабочего подхода: попадает в историю упражнения и в прогрессию. */
export async function logWorkingSet(exercise: Exercise, weight: number, reps: number, date: DayKey = today()): Promise<Workout> {
  const now = new Date().toISOString();
  const w: Workout = {
    id: uid(),
    date,
    title: `Запись: ${exercise.name}`,
    startedAt: now,
    finishedAt: now,
    kind: 'log',
    sets: [{ exerciseId: exercise.id, weight, reps, doneAt: now }],
  };
  await saveWorkout(w);
  return w;
}
export async function deleteWorkout(id: string) {
  await (await getStore()).remove('workouts', id);
}

/** Завершённые тренировки, новые сверху. */
export async function finishedWorkouts(from?: DayKey, to: DayKey = today()): Promise<Workout[]> {
  const list = await (await getStore()).query<Workout>('workouts', { ...(from ? { gte: { date: from } } : {}), lte: { date: to } });
  return list.filter((w) => w.finishedAt).sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));
}

export async function allFinished() {
  return finishedWorkouts();
}
