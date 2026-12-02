import { getStore } from '../../shared/db/store';
import type { DayKey, Exercise, PlanDay, TrainingPlan, Workout } from '../../shared/db/types';
import { addDays, today, weekdayIndex } from '../../shared/lib/dates';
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
export async function createExercise(e: Pick<Exercise, 'name' | 'muscle' | 'equipment'>): Promise<Exercise> {
  const ex: Exercise = { ...e, id: uid(), restSec: 90, weightStep: e.equipment === 'dumbbell' ? 1 : e.equipment === 'bodyweight' ? 0 : 2.5, custom: true };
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

export const dayForDate = (plan: TrainingPlan, date: DayKey): PlanDay | undefined => plan.days.find((d) => d.weekdays.includes(weekdayIndex(date)));

/** Ближайший день плана после даты (не включая её). */
export function nextDay(plan: TrainingPlan, date: DayKey): { day: PlanDay; date: DayKey } | undefined {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(date, i);
    const day = dayForDate(plan, d);
    if (day) return { day, date: d };
  }
  return undefined;
}

// ---------- тренировки ----------

export async function getWorkout(id: string) {
  return (await getStore()).get<Workout>('workouts', id);
}
export async function saveWorkout(w: Workout) {
  await (await getStore()).put('workouts', w);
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
