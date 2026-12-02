import { z } from 'zod';
import { chat, extractJson, AiError, type ChatConfig, type ChatMessage } from './qwen';
import type { Equipment, Exercise, Goal, Muscle, PlanDay, TrainingPlan, Workout } from '../../shared/db/types';
import { uid } from '../../shared/lib/id';
import { exerciseHistory } from '../../features/workouts/lib/training';

export type Experience = 'new' | '1y' | '3y' | 'pro';
export type AiPlanInput = {
  goal: Goal;
  experience: Experience;
  daysPerWeek: number;
  minutes: number;
  place: 'gym' | 'home';
  focus: Muscle[];
  limits: string;
};

/** Схема ответа из ТЗ. Всё, что не проходит проверку, отбрасываем и просим повторить. */
export const AiPlanSchema = z.object({
  title: z.string(),
  weeks: z.number().int().min(4).max(12),
  deloadWeeks: z.array(z.number().int()),
  rationale: z.string().max(400),
  days: z
    .array(
      z.object({
        title: z.string(),
        weekday: z.number().int().min(0).max(6),
        items: z
          .array(
            z.object({
              exercise: z.string(),
              isNew: z.boolean(),
              sets: z.number().int().min(1).max(6),
              repsMin: z.number().int(),
              repsMax: z.number().int(),
              startWeight: z.number().nullable(),
              note: z.string().optional(),
            }),
          )
          .min(3)
          .max(8),
      }),
    )
    .min(2)
    .max(6),
});
export type AiPlan = z.infer<typeof AiPlanSchema>;

const SCHEMA_HINT =
  '{"title":string,"weeks":4..12,"deloadWeeks":int[],"rationale":string(<=400),"days":[{"title":string,"weekday":0..6 (0=понедельник),"items":[{"exercise":string,"isNew":boolean,"sets":1..6,"repsMin":int,"repsMax":int,"startWeight":number|null,"note"?:string}] (3..8)}] (2..6)}';

const SYSTEM =
  'Ты тренер по силовым тренировкам. Составь план тренировок. Ответь только JSON по схеме, без пояснений и без markdown. ' +
  'Используй упражнения из списка exercises, новые помечай isNew. Учитывай ограничения и рабочие веса из history; ' +
  'для новых упражнений предложи осторожный стартовый вес (null для упражнений со своим весом). Разгрузочные недели — каждая четвёртая.';

export type HistoryItem = { exercise: string; weight: number; reps: number[] };

/** Рабочие веса за последние 8 недель: то, что уходит в Qwen вместе с анкетой. Имя, вес тела и питание не отправляем. */
export function buildHistory(workouts: Workout[], exercises: Exercise[]): HistoryItem[] {
  const out: HistoryItem[] = [];
  for (const ex of exercises) {
    const h = exerciseHistory(workouts, ex.id);
    const last = h.at(-1);
    if (last) out.push({ exercise: ex.name, weight: last.weight, reps: last.sets.filter((s) => s.weight === last.weight).map((s) => s.reps) });
  }
  return out;
}

export function buildMessages(input: AiPlanInput, history: HistoryItem[], exercises: Exercise[], note?: string): ChatMessage[] {
  const payload = {
    goal: input.goal,
    experience: input.experience,
    daysPerWeek: input.daysPerWeek,
    minutes: input.minutes,
    place: input.place,
    focus: input.focus,
    limits: input.limits,
    history,
    exercises: exercises.map((e) => e.name),
    schema: SCHEMA_HINT,
  };
  const msgs: ChatMessage[] = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: JSON.stringify(payload) },
  ];
  if (note) msgs.push({ role: 'user', content: note });
  return msgs;
}

export function parseAiPlan(text: string): AiPlan {
  const parsed = AiPlanSchema.safeParse(extractJson(text));
  if (!parsed.success) throw new AiError('bad_response', 'Qwen вернул план не по схеме');
  return parsed.data;
}

/** Просим Qwen план; если ответ не прошёл проверку — один раз просим исправить. */
export async function requestPlan(cfg: ChatConfig, input: AiPlanInput, history: HistoryItem[], exercises: Exercise[], opts?: { signal?: AbortSignal; fetchImpl?: typeof fetch }): Promise<AiPlan> {
  const first = await chat(cfg, buildMessages(input, history, exercises), { json: true, ...opts });
  try {
    return parseAiPlan(first.text);
  } catch (e) {
    if (!(e instanceof AiError) || e.code !== 'bad_response') throw e;
  }
  const retry = await chat(cfg, buildMessages(input, history, exercises, 'Прошлый ответ не прошёл проверку схемы. Верни исправленный JSON строго по схеме.'), { json: true, ...opts });
  return parseAiPlan(retry.text);
}

// ---------- превращаем ответ в план приложения ----------

const normName = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function guessMuscle(name: string): Muscle {
  const n = normName(name);
  if (/ягодич|мост|гиперэкст|отведен/.test(n)) return 'glutes';
  if (/тяг|подтяг|спин|лопат/.test(n)) return 'back';
  if (/жим лежа|жим гантел.* лежа|отжим|грудь|сведен/.test(n)) return 'chest';
  if (/плеч|мах|жим сидя|дельт/.test(n)) return 'shoulders';
  if (/бицепс|трицепс|сгибан.*рук|молоток|француз/.test(n)) return 'arms';
  if (/пресс|скручив|планк|подъем ног/.test(n)) return 'core';
  return 'legs';
}

export function guessEquipment(name: string): Equipment {
  const n = normName(name);
  if (/штанг/.test(n)) return 'barbell';
  if (/гантел/.test(n)) return 'dumbbell';
  if (/блок|кроссовер|канат/.test(n)) return 'cable';
  if (/тренажер/.test(n)) return 'machine';
  return 'bodyweight';
}

/**
 * Сопоставляет упражнения ответа с библиотекой по названию.
 * Неизвестные становятся новыми своими упражнениями (возвращаем их отдельно, чтобы сохранить).
 */
export function aiPlanToTraining(ai: AiPlan, library: Exercise[], ctx: { goal: Goal; model: string; minutes?: number; now?: Date }): { plan: TrainingPlan; created: Exercise[] } {
  const byName = new Map(library.map((e) => [normName(e.name), e]));
  const created: Exercise[] = [];
  const resolve = (name: string): Exercise => {
    const key = normName(name);
    const hit = byName.get(key) ?? library.find((e) => normName(e.name).includes(key) || key.includes(normName(e.name)));
    if (hit) return hit;
    const equipment = guessEquipment(name);
    const ex: Exercise = { id: uid(), name: name.trim(), muscle: guessMuscle(name), equipment, restSec: 90, weightStep: equipment === 'dumbbell' ? 1 : equipment === 'bodyweight' ? 0 : 2.5, custom: true };
    created.push(ex);
    byName.set(key, ex);
    return ex;
  };
  const days: PlanDay[] = ai.days.map((d) => ({
    id: uid(),
    title: d.title,
    weekdays: [d.weekday],
    time: '18:30',
    items: d.items.map((it) => ({
      exerciseId: resolve(it.exercise).id,
      sets: it.sets,
      repsMin: Math.min(it.repsMin, it.repsMax),
      repsMax: Math.max(it.repsMin, it.repsMax),
      startWeight: it.startWeight ?? undefined,
      note: it.note,
    })),
  }));
  const plan: TrainingPlan = {
    id: uid(),
    createdAt: (ctx.now ?? new Date()).toISOString(),
    source: 'ai',
    model: ctx.model,
    goal: ctx.goal,
    weeks: ai.weeks,
    deloadWeeks: ai.deloadWeeks.length ? ai.deloadWeeks : [4, 8].filter((w) => w <= ai.weeks),
    rationale: ai.rationale,
    minutes: ctx.minutes,
    days,
    active: false,
  };
  return { plan, created };
}

// ---------- запасной вариант без ИИ ----------

const SPLITS: Record<number, { title: string; muscles: Muscle[] }[]> = {
  2: [
    { title: 'Всё тело A', muscles: ['legs', 'back', 'chest', 'core'] },
    { title: 'Всё тело B', muscles: ['glutes', 'back', 'shoulders', 'core'] },
  ],
  3: [
    { title: 'Ноги и ягодицы', muscles: ['legs', 'glutes', 'core'] },
    { title: 'Верх тела', muscles: ['back', 'chest', 'shoulders', 'arms'] },
    { title: 'Всё тело', muscles: ['glutes', 'back', 'chest', 'core'] },
  ],
  4: [
    { title: 'Низ A', muscles: ['legs', 'glutes', 'core'] },
    { title: 'Верх A', muscles: ['back', 'chest', 'shoulders'] },
    { title: 'Низ B', muscles: ['glutes', 'legs', 'core'] },
    { title: 'Верх B', muscles: ['back', 'shoulders', 'arms'] },
  ],
  5: [
    { title: 'Ноги', muscles: ['legs', 'glutes'] },
    { title: 'Спина и руки', muscles: ['back', 'arms'] },
    { title: 'Грудь и плечи', muscles: ['chest', 'shoulders', 'core'] },
    { title: 'Ягодицы', muscles: ['glutes', 'legs', 'core'] },
    { title: 'Всё тело', muscles: ['back', 'chest', 'legs', 'arms'] },
  ],
};
const WEEKDAYS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5] };

/** План без ИИ: сплит по числу дней и библиотека упражнений. Для дома берём гантели и свой вес. */
export function buildLocalPlan(input: AiPlanInput, library: Exercise[], now = new Date()): TrainingPlan {
  const days = Math.min(5, Math.max(2, input.daysPerWeek));
  const perDay = input.minutes >= 75 ? 6 : input.minutes >= 60 ? 5 : 4;
  const pool = library.filter((e) => (input.place === 'home' ? e.equipment === 'dumbbell' || e.equipment === 'bodyweight' : true));
  const used = new Set<string>();
  const planDays: PlanDay[] = SPLITS[days].map((s, i) => {
    const muscles = [...s.muscles, ...input.focus.filter((m) => !s.muscles.includes(m)).slice(0, 1)];
    const items: PlanDay['items'] = [];
    let round = 0;
    while (items.length < perDay && round < 3) {
      for (const m of muscles) {
        if (items.length >= perDay) break;
        const ex = pool.filter((e) => e.muscle === m && !used.has(`${i}:${e.id}`)).sort((a, b) => Number(!!b.compound) - Number(!!a.compound))[0];
        if (!ex) continue;
        used.add(`${i}:${ex.id}`);
        items.push({ exerciseId: ex.id, sets: 3, repsMin: ex.compound ? 6 : 10, repsMax: ex.compound ? 10 : 15 });
      }
      round += 1;
    }
    return { id: uid(), title: s.title, weekdays: [WEEKDAYS[days][i]], time: '18:30', items };
  });
  return {
    id: uid(),
    createdAt: now.toISOString(),
    source: 'manual',
    goal: input.goal,
    weeks: 8,
    deloadWeeks: [4, 8],
    rationale: 'План собран по шаблону без ИИ. Стартовые веса подставятся после первой тренировки.',
    minutes: input.minutes,
    days: planDays,
    active: false,
  };
}
