import { create } from 'zustand';
import { getMeta, getRestSettings, META, setMeta, deleteMeta } from '../../shared/db/meta';
import type { Exercise, ID, PlanDay, RestSettings, TrainingPlan, Workout, WorkoutSet } from '../../shared/db/types';
import { dayKey, today } from '../../shared/lib/dates';
import { uid } from '../../shared/lib/id';
import { cancelReminder, REMINDER } from '../../shared/lib/notifications';
import { round } from '../../shared/lib/parseNumber';
import { deloadWeight, exerciseHistory, isDeloadWeek, nextWeight, planWeekIndex, restFor } from './lib/training';
import { listExercises, saveWorkout, finishedWorkouts } from './repo';

export type SessionSet = { weight: number; reps: number; done: boolean };
export type SessionExercise = {
  exerciseId: ID;
  name: string;
  step: number;
  restSec: number;
  repsMin: number;
  repsMax: number;
  sets: SessionSet[];
  last: string;
};
export type Rest = { endsAt: number; kind: 'set' | 'ex'; baseSec: number };

export type Session = {
  workoutId: ID;
  planDayId?: ID;
  title: string;
  startedAt: string;
  exercises: SessionExercise[];
  exIdx: number;
  done: WorkoutSet[];
  rest: Rest | null;
  /** Сдвиг таймера на этом упражнении (±15 с): предлагаем «Запомнить». */
  delta: number;
  justSaved: boolean;
  deload: boolean;
};

type State = {
  session: Session | null;
  loaded: boolean;
  load: () => Promise<void>;
  start: (day: PlanDay, plan: TrainingPlan) => Promise<void>;
  startEmpty: (title: string) => Promise<void>;
  addExercises: (exs: Exercise[]) => Promise<void>;
  adjustSet: (setIdx: number, patch: { weight?: number; reps?: number }) => void;
  completeSet: () => Promise<void>;
  nextExercise: () => Promise<void>;
  adjustRest: (sec: number) => void;
  skipRest: () => void;
  rememberRest: () => Promise<void>;
  finish: () => Promise<Workout | null>;
  cancel: () => Promise<void>;
};

const persist = (s: Session | null) => (s ? setMeta(META.activeWorkout, s) : deleteMeta(META.activeWorkout));

/** «40 кг × 10, 10, 9» — прошлый раз. */
export function lastLine(sets: { weight: number; reps: number }[]): string {
  if (!sets.length) return 'раньше не делала';
  const w = Math.max(...sets.map((s) => s.weight));
  const same = sets.filter((s) => s.weight === w);
  return `${String(w).replace('.', ',')} кг × ${same.map((s) => s.reps).join(', ')}`;
}

/** Собирает подходы упражнения: вес — по прогрессии из прошлой тренировки, повторы — как в прошлый раз. */
export function buildSets(args: {
  item: { sets: number; repsMin: number; repsMax: number; startWeight?: number };
  history: { weight: number; reps: number }[];
  step: number;
  deload: boolean;
}): SessionSet[] {
  const { item, history, step, deload } = args;
  const { weight: progressed, bumped } = nextWeight({ last: history, targetSets: item.sets, repsMax: item.repsMax, step });
  let base = history.length ? progressed : item.startWeight ?? 0;
  if (deload) base = deloadWeight(base, step);
  return Array.from({ length: item.sets }, (_, i) => {
    const prev = history[i];
    const reps = !bumped && prev && prev.weight === progressed ? Math.min(Math.max(prev.reps, item.repsMin), item.repsMax) : item.repsMin;
    return { weight: round(base, 2), reps, done: false };
  });
}

function emptySession(title: string, planDayId?: ID, deload = false): Session {
  return { workoutId: uid(), planDayId, title, startedAt: new Date().toISOString(), exercises: [], exIdx: 0, done: [], rest: null, delta: 0, justSaved: false, deload };
}

async function exerciseRow(ex: Exercise, item: { sets: number; repsMin: number; repsMax: number; startWeight?: number }, finished: Workout[], rest: RestSettings, deload: boolean): Promise<SessionExercise> {
  const h = exerciseHistory(finished, ex.id).at(-1);
  const hist = h ? h.sets.map((s) => ({ weight: s.weight, reps: s.reps })) : [];
  return {
    exerciseId: ex.id,
    name: ex.name,
    step: ex.weightStep,
    restSec: restFor(ex, rest),
    repsMin: item.repsMin,
    repsMax: item.repsMax,
    sets: buildSets({ item, history: hist, step: ex.weightStep, deload }),
    last: lastLine(hist),
  };
}

export const useSession = create<State>((set, get) => {
  const update = (fn: (s: Session) => Session) => {
    const cur = get().session;
    if (!cur) return;
    const next = fn(cur);
    set({ session: next });
    void persist(next);
  };

  return {
    session: null,
    loaded: false,

    async load() {
      const saved = await getMeta<Session | null>(META.activeWorkout, null);
      set({ session: saved, loaded: true });
    },

    async start(day, plan) {
      const [library, finished, rest] = await Promise.all([listExercises(), finishedWorkouts(), getRestSettings()]);
      const deload = isDeloadWeek(plan, planWeekIndex(plan, today()));
      const s = emptySession(day.title, day.id, deload);
      for (const item of day.items) {
        const ex = library.find((e) => e.id === item.exerciseId);
        if (ex) s.exercises.push(await exerciseRow(ex, item, finished, rest, deload));
      }
      set({ session: s });
      await persist(s);
    },

    async startEmpty(title) {
      const s = emptySession(title);
      set({ session: s });
      await persist(s);
    },

    async addExercises(exs) {
      const [finished, rest] = await Promise.all([finishedWorkouts(), getRestSettings()]);
      const rows = await Promise.all(exs.map((ex) => exerciseRow(ex, { sets: 3, repsMin: 8, repsMax: 12 }, finished, rest, false)));
      update((s) => ({ ...s, exercises: [...s.exercises, ...rows] }));
    },

    adjustSet(i, patch) {
      update((s) => ({
        ...s,
        exercises: s.exercises.map((e, k) =>
          k !== s.exIdx
            ? e
            : { ...e, sets: e.sets.map((x, j) => (j === i ? { ...x, weight: patch.weight != null ? Math.max(0, round(patch.weight, 2)) : x.weight, reps: patch.reps != null ? Math.max(1, patch.reps) : x.reps } : x)) },
        ),
      }));
    },

    async completeSet() {
      // Настройки читаем до обращения к состоянию: пока ждём базу, второе нажатие не должно засчитать тот же подход ещё раз.
      const auto = (await getRestSettings()).auto;
      update((st) => {
        const ex = st.exercises[st.exIdx];
        const idx = ex ? ex.sets.findIndex((x) => !x.done) : -1;
        if (idx < 0) return st;
        const cur = ex.sets[idx];
        const base = ex.restSec;
        return {
          ...st,
          exercises: st.exercises.map((e, k) => (k === st.exIdx ? { ...e, sets: e.sets.map((x, j) => (j === idx ? { ...x, done: true } : x)) } : e)),
          done: [...st.done, { exerciseId: ex.exerciseId, weight: cur.weight, reps: cur.reps, doneAt: new Date().toISOString() }],
          rest: auto ? { endsAt: Date.now() + base * 1000, kind: 'set', baseSec: base } : null,
          delta: 0,
          justSaved: false,
        };
      });
    },

    async nextExercise() {
      const rest = await getRestSettings();
      update((s) => ({
        ...s,
        exIdx: Math.min(s.exIdx + 1, s.exercises.length - 1),
        rest: { endsAt: Date.now() + rest.between * 1000, kind: 'ex', baseSec: rest.between },
        delta: 0,
        justSaved: false,
      }));
    },

    adjustRest(sec) {
      update((s) => ({
        ...s,
        rest: s.rest ? { ...s.rest, endsAt: Math.max(Date.now(), s.rest.endsAt + sec * 1000) } : { endsAt: Date.now() + Math.max(0, sec) * 1000, kind: 'set', baseSec: 0 },
        delta: s.delta + sec,
      }));
    },

    skipRest() {
      update((s) => ({ ...s, rest: s.rest ? { ...s.rest, endsAt: Date.now() } : null }));
    },

    /** «Запомнить»: новое время отдыха этого упражнения сохраняется в настройках. */
    async rememberRest() {
      const s = get().session;
      if (!s || !s.delta) return;
      const ex = s.exercises[s.exIdx];
      const sec = Math.min(600, Math.max(15, ex.restSec + s.delta));
      const rest = await getRestSettings();
      await setMeta(META.rest, { ...rest, custom: { ...rest.custom, [ex.exerciseId]: sec } });
      update((st) => ({ ...st, exercises: st.exercises.map((e, k) => (k === st.exIdx ? { ...e, restSec: sec } : e)), delta: 0, justSaved: true }));
    },

    async finish() {
      const s = get().session;
      if (!s) return null;
      const w: Workout = {
        id: s.workoutId,
        date: dayKey(new Date(s.startedAt)),
        planDayId: s.planDayId,
        title: s.title,
        startedAt: s.startedAt,
        finishedAt: new Date().toISOString(),
        sets: s.done,
      };
      if (!w.sets.length) {
        await get().cancel();
        return null;
      }
      await saveWorkout(w);
      set({ session: null });
      void cancelReminder(REMINDER.rest);
      await persist(null);
      return w;
    },

    async cancel() {
      set({ session: null });
      void cancelReminder(REMINDER.rest);
      await persist(null);
    },
  };
});

/** Оставшееся время отдыха в секундах. */
export const restLeft = (rest: Rest | null, now = Date.now()) => (rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0);
