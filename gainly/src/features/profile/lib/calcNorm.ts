import type { DailyType, Goal, Lifestyle, Macros, StepsBand, WorkoutLen, WorkoutsBand } from '../../../shared/db/types';

export type { DailyType, Goal, Lifestyle, Macros, StepsBand, WorkoutLen, WorkoutsBand };

// ---------- варианты ответов на вопросы об активности ----------

/** Средние шаги в день: полосы и значение, которое берём в расчёт (середина полосы, «25 тыс. +» считаем как 27 500). */
export const STEPS_BANDS: { value: StepsBand; label: string; steps: number }[] = [
  { value: 'lt4', label: 'до 4 000', steps: 3000 },
  { value: '4-6', label: '4–6 тыс.', steps: 5000 },
  { value: '6-8', label: '6–8 тыс.', steps: 7000 },
  { value: '8-10', label: '8–10 тыс.', steps: 9000 },
  { value: '10-12', label: '10–12 тыс.', steps: 11000 },
  { value: '12-15', label: '12–15 тыс.', steps: 13500 },
  { value: '15-18', label: '15–18 тыс.', steps: 16500 },
  { value: '18-20', label: '18–20 тыс.', steps: 19000 },
  { value: '20-25', label: '20–25 тыс.', steps: 22500 },
  { value: '25+', label: '25 тыс. и больше', steps: 27500 },
];

/** Полноценные тренировки в неделю (силовая, функциональная; разминка 10 минут не считается). */
export const WORKOUT_BANDS: { value: WorkoutsBand; label: string; perWeek: number }[] = [
  { value: '0', label: 'Не тренируюсь', perWeek: 0 },
  { value: '1-2', label: '1–2', perWeek: 1.5 },
  { value: '3-4', label: '3–4', perWeek: 3.5 },
  { value: '5+', label: '5 и больше', perWeek: 5.5 },
];

export const WORKOUT_LEN: { value: WorkoutLen; label: string; minutes: number }[] = [
  { value: 'lt60', label: 'до часа', minutes: 45 },
  { value: '60-90', label: '1–1,5 часа', minutes: 75 },
  { value: '90-120', label: '1,5–2 часа', minutes: 105 },
];

/** Как проходит день помимо шагов и тренировок. Доля от базового обмена. */
export const DAILY_OPTIONS: { value: DailyType; title: string; sub: string; share: number }[] = [
  { value: 'sit', title: 'В основном сижу', sub: 'Офис или учёба, кроме шагов почти нет движения', share: 0 },
  { value: 'mixed', title: 'Смешанная', sub: 'Часть дня сижу, часть двигаюсь', share: 0.07 },
  { value: 'stand', title: 'Большую часть дня на ногах', sub: 'Работа и быт: постоянное движение', share: 0.15 },
];

export const DEFAULT_LIFESTYLE: Lifestyle = { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' };

// ---------- расчёт ----------

export type NormInput = {
  sex: 'f' | 'm';
  age: number;
  heightCm: number;
  weightKg: number;
  goal: Goal;
  lifestyle?: Lifestyle;
  /** Дефицит для цели «снизить вес», %: 10, 15 или 20. */
  deficit?: number;
};

const GOAL_ADJUST: Record<Exclude<Goal, 'cut'>, number> = { maintain: 0, recomp: -0.05, bulk: 0.1 };
export const DEFAULT_DEFICIT = 15;
export const DEFICIT_OPTIONS = [10, 15, 20] as const;

/** ккал на шаг на кг веса: ≈ 0,035 ккал на шаг при 61 кг. */
const KCAL_PER_STEP_PER_KG = 0.00057;
/** Силовая тренировка ≈ 0,07 ккал на кг веса в минуту. */
const KCAL_PER_MIN_PER_KG = 0.07;
/** Термический эффект пищи и мелкие траты: +10%. */
const TEF = 1.1;
const MAX_TDEE_FACTOR = 2.4;
const MIN_KCAL = { f: 1200, m: 1500 } as const;

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export const bmiOf = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

/** Допустимый дефицит ограничен ИМТ: при ИМТ ниже 17,5 дефицита нет, ниже 20 не больше 10%. */
export function allowedDeficits(bmi: number): number[] {
  if (bmi < 17.5) return [];
  if (bmi < 20) return [10];
  return [...DEFICIT_OPTIONS];
}

export function effectiveDeficit(bmi: number, wanted = DEFAULT_DEFICIT): number {
  const ok = allowedDeficits(bmi);
  if (!ok.length) return 0;
  return Math.min(wanted, Math.max(...ok));
}

export type NormDetails = {
  bmr: number;
  stepsKcal: number;
  workoutKcal: number;
  dailyKcal: number;
  tdee: number;
  /** Поправка к калориям по цели, доля: −0,15 = дефицит 15%. */
  adjust: number;
  bmi: number;
  /** Вес для белка и жиров: при ИМТ выше 25 — условный вес по ИМТ 25. */
  macroWeightKg: number;
  conditional: boolean;
  norm: Macros;
};

/**
 * Норма калорий и БЖУ.
 * Базовый обмен по Миффлину — Сан-Жеору + шаги + тренировки + активность в течение дня, всё плюс 10% на переваривание.
 * Цель сдвигает калории; белок 2 г/кг на сушке и 1,8 в остальных случаях, жиры 1 г/кг, углеводы — остаток; БЖУ до 5 г.
 */
export function calcNormDetails({ sex, age, heightCm, weightKg, goal, lifestyle = DEFAULT_LIFESTYLE, deficit = DEFAULT_DEFICIT }: NormInput): NormDetails {
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161);
  const steps = STEPS_BANDS.find((s) => s.value === lifestyle.steps)?.steps ?? 7000;
  const perWeek = WORKOUT_BANDS.find((w) => w.value === lifestyle.workouts)?.perWeek ?? 0;
  const minutes = WORKOUT_LEN.find((w) => w.value === lifestyle.workoutLen)?.minutes ?? 60;
  const share = DAILY_OPTIONS.find((d) => d.value === lifestyle.daily)?.share ?? 0;

  const stepsKcal = steps * KCAL_PER_STEP_PER_KG * weightKg;
  const workoutKcal = (perWeek * minutes * KCAL_PER_MIN_PER_KG * weightKg) / 7;
  const dailyKcal = bmr * share;
  const tdee = Math.min((bmr + stepsKcal + workoutKcal + dailyKcal) * TEF, bmr * MAX_TDEE_FACTOR);

  const bmi = bmiOf(weightKg, heightCm);
  const adjust = goal === 'cut' ? (0 - effectiveDeficit(bmi, deficit)) / 100 : GOAL_ADJUST[goal];
  const kcal = Math.max(MIN_KCAL[sex], roundTo(tdee * (1 + adjust), 10));

  const conditional = bmi > 25;
  const macroWeightKg = conditional ? 25 * (heightCm / 100) ** 2 : weightKg;
  const protein = roundTo(macroWeightKg * (goal === 'cut' ? 2 : 1.8), 5);
  const fat = roundTo(macroWeightKg, 5);
  const carbs = Math.max(0, roundTo((kcal - protein * 4 - fat * 9) / 4, 5));

  return {
    bmr: Math.round(bmr),
    stepsKcal: Math.round(stepsKcal),
    workoutKcal: Math.round(workoutKcal),
    dailyKcal: Math.round(dailyKcal),
    tdee: Math.round(tdee),
    adjust,
    bmi,
    macroWeightKg,
    conditional,
    norm: { kcal, protein, fat, carbs },
  };
}

export const calcNorm = (input: NormInput): Macros => calcNormDetails(input).norm;

/** Клетчатка: 14 г на каждые 1000 ккал. */
export const fiberNorm = (kcal: number) => Math.round((kcal / 1000) * 14);

export const ageFromBirthYear = (birthYear: number, now = new Date()) => now.getFullYear() - birthYear;

export const GOAL_TITLES: Record<Goal, string> = { cut: 'Снижение веса', maintain: 'Поддержание', recomp: 'Рекомпозиция', bulk: 'Набор мышц' };
export const GOAL_SHORT: Record<Goal, string> = { cut: 'Снижение', maintain: 'Поддержание', recomp: 'Рекомпозиция', bulk: 'Набор' };

/** Подпись под нормой: что это значит по весу. */
export function goalHint(goal: Goal, deficit = DEFAULT_DEFICIT, bmi = 22): string {
  if (goal === 'cut') {
    const d = effectiveDeficit(bmi, deficit);
    return d ? `дефицит ${d}%,\nмедленное снижение веса` : 'вес низкий,\nдефицит не нужен';
  }
  return { maintain: 'поддержание\nтекущего веса', recomp: 'дефицит 5%, больше белка,\nвес почти не меняется', bulk: 'профицит 10%,\nдля набора мышц' }[goal];
}

export function adjustLabel(goal: Goal, adjust: number): string {
  const pct = Math.round(Math.abs(adjust) * 100);
  if (goal === 'maintain') return 'Поддержание веса, без поправки';
  if (goal === 'cut') return pct ? `Снижение веса, минус ${pct}%` : 'Снижение веса, дефицит не нужен';
  return goal === 'recomp' ? `Рекомпозиция, минус ${pct}%` : `Набор мышц, плюс ${pct}%`;
}

export const proteinPerKg = (goal: Goal) => (goal === 'cut' ? 2 : 1.8);

export const GOAL_OPTIONS: { value: Goal; title: string; sub: string; tint: 'food' | 'activitySoft' | 'bodySoft' | 'trainingSoft' }[] = [
  { value: 'cut', title: 'Снизить вес', sub: 'Умеренный дефицит, без жёстких диет', tint: 'food' },
  { value: 'maintain', title: 'Держать форму', sub: 'Питание на поддержание', tint: 'activitySoft' },
  { value: 'recomp', title: 'Рекомпозиция', sub: 'Меньше жира, больше мышц, вес почти тот же', tint: 'bodySoft' },
  { value: 'bulk', title: 'Набрать мышцы', sub: 'Небольшой профицит', tint: 'trainingSoft' },
];

/** Короткое описание образа жизни для строки в профиле. */
export function lifestyleSummary(l: Lifestyle): string {
  const steps = STEPS_BANDS.find((s) => s.value === l.steps)?.label ?? '';
  const w = WORKOUT_BANDS.find((x) => x.value === l.workouts);
  return `${steps} шагов, ${w && w.perWeek > 0 ? `тренировок в неделю: ${w.label}` : 'без тренировок'}`;
}
