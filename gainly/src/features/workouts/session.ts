import { create } from 'zustand';
import { getMeta, getRestSettings, META, setMeta, deleteMeta } from '../../shared/db/meta';
import type { Exercise, ID, PlanDay, RestSettings, Track, TrainingPlan, Workout, WorkoutSet } from '../../shared/db/types';
import { dayKey, today } from '../../shared/lib/dates';
import { uid } from '../../shared/lib/id';
import { cancelReminder, REMINDER } from '../../shared/lib/notifications';
import { round } from '../../shared/lib/parseNumber';
import { deloadWeight, exerciseHistory, formatSets, hardStreak, isDeloadWeek, nextTarget, planWeekIndex, restFor, roundToStep, trackOf } from './lib/training';
import { listExercises, saveWorkout, finishedWorkouts } from './repo';

export type SessionSet = { weight: number; reps: number; done: boolean; warmup?: boolean };
export type SessionExercise = {
  exerciseId: ID;
  name: string;
  step: number;
  restSec: number;
  repsMin: number;
  repsMax: number;
  track: Track;
  sets: SessionSet[];
  last: string;
  skipped?: boolean;
  /** Вес или повторы, которые поставила бы прогрессия, если не держать нагрузку. */
  openWeight?: number;
  openReps?: number;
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
  /** Длительность последнего отдыха: кнопка «Ещё раз» запускает тот же отсчёт. */
  lastRestSec?: number;
  deload: boolean;
  /** Две тяжёлые тренировки подряд: прогрессию держим, пока человек не решит иначе. */
  holdBump: boolean;
  hardStreak: number;
};

type State = {
  session: Session | null;
  loaded: boolean;
  persistError: string | null;
  load: () => Promise<void>;
  start: (day: PlanDay, plan: TrainingPlan) => Promise<void>;
  startEmpty: (title: string) => Promise<void>;
  addExercises: (exs: Exercise[]) => Promise<void>;
  adjustSet: (setIdx: number, patch: { weight?: number; reps?: number }) => void;
  completeSet: () => Promise<void>;
  undoLastSet: () => Promise<void>;
  skipWarmup: () => void;
  skipExercise: () => Promise<void>;
  prevExercise: () => void;
  nextExercise: () => Promise<void>;
  adjustRest: (sec: number) => void;
  skipRest: () => void;
  restartRest: () => void;
  rememberRest: () => Promise<void>;
  applyDeload: () => void;
  releaseHold: () => void;
  finish: () => Promise<Workout | null>;
  cancel: () => Promise<void>;
};

let persistChain = Promise.resolve();
const persist = (s: Session | null) => {
  persistChain = persistChain
    .then(() => (s ? setMeta(META.activeWorkout, s) : deleteMeta(META.activeWorkout)))
    .then(() => {
      if (useSession.getState().persistError) useSession.setState({ persistError: null });
    })
    .catch(() => {
      useSession.setState({ persistError: 'Не получилось сохранить тренировку. Проверь память телефона и не закрывай приложение' });
    });
  return persistChain;
};

/** «40 кг × 10, 10, 9» — прошлый раз. */
export function lastLine(sets: { weight: number; reps: number }[], track: Track = 'load'): string {
  if (!sets.length) return 'раньше не делала';
  return formatSets(sets, track);
}

export function warmupSets(working: SessionSet, track: Track, step: number): SessionSet[] {
  if (track === 'load') {
    if (working.weight <= 0) return [];
    const first = roundToStep(working.weight * 0.5, step || 0.5);
    const second = roundToStep(working.weight * 0.7, step || 0.5);
    const out: SessionSet[] = [];
    if (first > 0 && first < working.weight) out.push({ weight: first, reps: Math.min(8, working.reps), done: false, warmup: true });
    if (second > first && second < working.weight) out.push({ weight: second, reps: Math.min(5, working.reps), done: false, warmup: true });
    return out;
  }
  const light = Math.max(1, Math.round(working.reps * (track === 'time' ? 0.5 : 0.5)));
  if (light >= working.reps) return [];
  return [{ weight: 0, reps: light, done: false, warmup: true }];
}

/** Собирает рабочие подходы: вес или повторы — по прогрессии, плюс разминка перед первым рабочим. */
export function buildSets(args: {
  item: { sets: number; repsMin: number; repsMax: number; startWeight?: number };
  history: { weight: number; reps: number }[];
  step: number;
  deload: boolean;
  track?: Track;
  hold?: boolean;
}): SessionSet[] {
  const { item, history, step, deload, hold } = args;
  const track = args.track ?? 'load';
  const held = nextTarget({ last: history, targetSets: item.sets, repsMax: item.repsMax, step, track, hold });
  const open = nextTarget({ last: history, targetSets: item.sets, repsMax: item.repsMax, step, track, hold: false });
  const next = hold ? held : open;
  let weight = history.length ? next.weight : item.startWeight ?? 0;
  if (track !== 'load') weight = 0;
  if (deload && track === 'load') weight = deloadWeight(weight, step);
  const work = Array.from({ length: item.sets }, (_, i) => {
    const prev = history[i];
    let reps = item.repsMin;
    if (track === 'load') {
      reps = !next.bumped && prev && prev.weight === next.weight ? Math.min(Math.max(prev.reps, item.repsMin), item.repsMax) : item.repsMin;
    } else if (history.length) {
      reps = next.bumped ? next.reps : prev ? Math.max(prev.reps, item.repsMin) : item.repsMin;
    }
    if (deload && track !== 'load') reps = Math.max(1, Math.round(reps * 0.8));
    return { weight: round(weight, 2), reps, done: false };
  });
  return [...warmupSets(work[0], track, step), ...work];
}

export function openTargets(args: { history: { weight: number; reps: number }[]; item: { sets: number; repsMax: number }; step: number; track: Track }) {
  return nextTarget({ last: args.history, targetSets: args.item.sets, repsMax: args.item.repsMax, step: args.step, track: args.track, hold: false });
}

function emptySession(title: string, planDayId?: ID, deload = false, holdBump = false, streak = 0): Session {
  return { workoutId: uid(), planDayId, title, startedAt: new Date().toISOString(), exercises: [], exIdx: 0, done: [], rest: null, delta: 0, justSaved: false, deload, holdBump, hardStreak: streak };
}

async function exerciseRow(ex: Exercise, item: { sets: number; repsMin: number; repsMax: number; startWeight?: number }, finished: Workout[], rest: RestSettings, deload: boolean, hold: boolean): Promise<SessionExercise> {
  const track = trackOf(ex);
  const h = exerciseHistory(finished, ex.id).at(-1);
  const hist = h ? h.sets.map((s) => ({ weight: s.weight, reps: s.reps })) : [];
  const open = openTargets({ history: hist, item, step: ex.weightStep, track });
  return {
    exerciseId: ex.id,
    name: ex.name,
    step: ex.weightStep,
    restSec: restFor(ex, rest),
    repsMin: item.repsMin,
    repsMax: item.repsMax,
    track,
    sets: buildSets({ item, history: hist, step: ex.weightStep, deload, track, hold }),
    last: lastLine(hist, track),
    openWeight: open.weight,
    openReps: open.bumped ? open.reps : undefined,
  };
}

const currentSetIndex = (ex: SessionExercise) => ex.sets.findIndex((s) => !s.done);

function applyDeloadToSession(s: Session): Session {
  return {
    ...s,
    deload: true,
    holdBump: false,
    exercises: s.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((x) => {
        if (x.done) return x;
        if (e.track === 'load') return { ...x, weight: deloadWeight(x.weight, e.step) };
        return { ...x, reps: Math.max(1, Math.round(x.reps * 0.8)) };
      }),
    })),
  };
}

function releaseHoldOnSession(s: Session): Session {
  return {
    ...s,
    holdBump: false,
    exercises: s.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((x) => {
        if (x.done) return x;
        if (e.track === 'load' && e.openWeight != null) {
          const work = { ...x, weight: x.warmup ? x.weight : e.openWeight };
          if (x.warmup) {
            const warm = warmupSets({ weight: e.openWeight, reps: e.repsMin, done: false }, e.track, e.step);
            const idx = e.sets.filter((z) => z.warmup).indexOf(x);
            return warm[idx] ? { ...warm[idx], done: false } : x;
          }
          return { ...work, reps: e.openWeight !== x.weight ? e.repsMin : x.reps };
        }
        if (e.track !== 'load' && e.openReps != null && !x.warmup) return { ...x, reps: e.openReps };
        return x;
      }),
    })),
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
    persistError: null,

    async load() {
      const saved = await getMeta<Session | null>(META.activeWorkout, null);
      const session = saved
        ? {
            ...saved,
            holdBump: saved.holdBump ?? false,
            hardStreak: saved.hardStreak ?? 0,
            exercises: saved.exercises.map((e) => ({ ...e, track: e.track ?? 'load' })),
          }
        : null;
      set({ session, loaded: true });
    },

    async start(day, plan) {
      const [library, finished, rest] = await Promise.all([listExercises(), finishedWorkouts(), getRestSettings()]);
      const deload = isDeloadWeek(plan, planWeekIndex(plan, today()));
      const streak = hardStreak(finished);
      const hold = streak >= 2 && !deload;
      const s = emptySession(day.title, day.id, deload, hold, streak);
      for (const item of day.items) {
        const ex = library.find((e) => e.id === item.exerciseId);
        if (ex) s.exercises.push(await exerciseRow(ex, item, finished, rest, deload, hold));
      }
      set({ session: s });
      await persist(s);
    },

    async startEmpty(title) {
      const finished = await finishedWorkouts();
      const streak = hardStreak(finished);
      const s = emptySession(title, undefined, false, streak >= 2, streak);
      set({ session: s });
      await persist(s);
    },

    async addExercises(exs) {
      const [finished, rest] = await Promise.all([finishedWorkouts(), getRestSettings()]);
      const hold = !!get().session?.holdBump;
      const deload = !!get().session?.deload;
      const rows = await Promise.all(exs.map((ex) => exerciseRow(ex, { sets: 3, repsMin: trackOf(ex) === 'time' ? 20 : 8, repsMax: trackOf(ex) === 'time' ? 40 : 12 }, finished, rest, deload, hold)));
      update((s) => ({ ...s, exercises: [...s.exercises, ...rows] }));
    },

    adjustSet(i, patch) {
      update((s) => {
        const ex = s.exercises[s.exIdx];
        if (!ex) return s;
        const nextSet = {
          ...ex.sets[i],
          weight: patch.weight != null ? Math.max(0, round(patch.weight, 2)) : ex.sets[i].weight,
          reps: patch.reps != null ? Math.max(1, patch.reps) : ex.sets[i].reps,
        };
        const nth = ex.sets.slice(0, i + 1).filter((x) => x.done).length;
        let seen = 0;
        return {
          ...s,
          exercises: s.exercises.map((e, k) => (k !== s.exIdx ? e : { ...e, sets: e.sets.map((x, j) => (j === i ? nextSet : x)) })),
          done: !ex.sets[i]?.done
            ? s.done
            : s.done.map((d) => {
                if (d.exerciseId !== ex.exerciseId) return d;
                seen += 1;
                return seen === nth ? { ...d, weight: nextSet.weight, reps: nextSet.reps } : d;
              }),
        };
      });
    },

    async completeSet() {
      const auto = (await getRestSettings()).auto;
      update((st) => {
        const ex = st.exercises[st.exIdx];
        const idx = ex ? currentSetIndex(ex) : -1;
        if (idx < 0) return st;
        const cur = ex.sets[idx];
        const restSec = cur.warmup ? 60 : ex.restSec;
        return {
          ...st,
          exercises: st.exercises.map((e, k) => (k === st.exIdx ? { ...e, sets: e.sets.map((x, j) => (j === idx ? { ...x, done: true } : x)), skipped: false } : e)),
          done: [...st.done, { exerciseId: ex.exerciseId, weight: cur.weight, reps: cur.reps, doneAt: new Date().toISOString(), warmup: cur.warmup }],
          rest: auto ? { endsAt: Date.now() + restSec * 1000, kind: 'set', baseSec: restSec } : null,
          lastRestSec: restSec,
          delta: 0,
          justSaved: false,
        };
      });
    },

    async undoLastSet() {
      update((st) => {
        if (!st.done.length) return st;
        const last = st.done.at(-1)!;
        const exIdx = [...st.exercises].map((e, i) => ({ e, i })).reverse().find(({ e }) => e.exerciseId === last.exerciseId)?.i ?? st.exIdx;
        const ex = st.exercises[exIdx];
        const doneCount = ex.sets.filter((s) => s.done).length;
        let seen = 0;
        return {
          ...st,
          exIdx,
          rest: null,
          done: st.done.slice(0, -1),
          exercises: st.exercises.map((e, k) => {
            if (k !== exIdx) return e;
            return {
              ...e,
              skipped: false,
              sets: e.sets.map((s) => {
                if (!s.done) return s;
                seen += 1;
                return seen === doneCount ? { ...s, done: false } : s;
              }),
            };
          }),
        };
      });
    },

    skipWarmup() {
      update((st) => {
        const ex = st.exercises[st.exIdx];
        if (!ex) return st;
        return {
          ...st,
          rest: null,
          exercises: st.exercises.map((e, k) => (k === st.exIdx ? { ...e, sets: e.sets.filter((s) => !(s.warmup && !s.done)) } : e)),
        };
      });
    },

    async skipExercise() {
      const rest = await getRestSettings();
      update((s) => {
        const last = s.exIdx >= s.exercises.length - 1;
        return {
          ...s,
          exercises: s.exercises.map((e, k) => (k === s.exIdx ? { ...e, skipped: true } : e)),
          exIdx: last ? s.exIdx : s.exIdx + 1,
          rest: last ? null : { endsAt: Date.now() + rest.between * 1000, kind: 'ex', baseSec: rest.between },
          lastRestSec: last ? s.lastRestSec : rest.between,
          delta: 0,
          justSaved: false,
        };
      });
    },

    prevExercise() {
      update((s) => ({ ...s, exIdx: Math.max(0, s.exIdx - 1), rest: null, delta: 0, justSaved: false }));
    },

    async nextExercise() {
      const rest = await getRestSettings();
      update((s) => ({
        ...s,
        exIdx: Math.min(s.exIdx + 1, s.exercises.length - 1),
        rest: { endsAt: Date.now() + rest.between * 1000, kind: 'ex', baseSec: rest.between },
        lastRestSec: rest.between,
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

    restartRest() {
      update((s) => {
        const sec = s.lastRestSec ?? s.rest?.baseSec;
        if (!sec) return s;
        return { ...s, rest: { endsAt: Date.now() + sec * 1000, kind: s.rest?.kind ?? 'set', baseSec: sec }, lastRestSec: sec };
      });
    },

    async rememberRest() {
      const s = get().session;
      if (!s || !s.delta) return;
      const ex = s.exercises[s.exIdx];
      const sec = Math.min(600, Math.max(15, ex.restSec + s.delta));
      const rest = await getRestSettings();
      await setMeta(META.rest, { ...rest, custom: { ...rest.custom, [ex.exerciseId]: sec } });
      update((st) => ({ ...st, exercises: st.exercises.map((e, k) => (k === st.exIdx ? { ...e, restSec: sec } : e)), delta: 0, justSaved: true }));
    },

    applyDeload() {
      update(applyDeloadToSession);
    },

    releaseHold() {
      update(releaseHoldOnSession);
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
        kind: 'session',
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
