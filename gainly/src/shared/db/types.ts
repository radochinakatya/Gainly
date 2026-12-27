// Доменные типы по ТЗ (раздел «Модель данных»), расширены тем, что есть в дизайне.

export type ID = string;
/** Локальный день: «2026-10-29». */
export type DayKey = string;

export type Macros = { kcal: number; protein: number; fat: number; carbs: number };
/** КБЖУ + клетчатка (на 100 г/мл или на порцию). */
export type Nutrients = Macros & { fiber: number };

export type Goal = 'cut' | 'maintain' | 'recomp' | 'bulk';
/** Среднее число шагов в день (полосы, как на shirmanova.ru/calc). */
export type StepsBand = 'lt4' | '4-6' | '6-8' | '8-10' | '10-12' | '12-15' | '15-18' | '18-20' | '20-25' | '25+';
export type WorkoutsBand = '0' | '1-2' | '3-4' | '5+';
export type WorkoutLen = 'lt60' | '60-90' | '90-120';
export type DailyType = 'sit' | 'mixed' | 'stand';
export type Lifestyle = { steps: StepsBand; workouts: WorkoutsBand; workoutLen: WorkoutLen; daily: DailyType };
export type Meal = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export type Unit = 'g' | 'ml';

export type Profile = {
  name: string;
  sex: 'f' | 'm';
  birthYear: number;
  heightCm: number;
  /** Образ жизни: шаги, тренировки, дневная активность. */
  lifestyle: Lifestyle;
  goal: Goal;
  /** Дефицит для цели «снизить вес», %. */
  deficit?: number;
  normOverride?: Macros;
  /** Рассчитанная норма на момент последнего пересчёта: меняется только с согласия пользователя. */
  norm?: Macros;
  /** Вес, при котором посчитана норма. */
  normWeightKg?: number;
  /** Вес, при котором пользователь ответил «не сейчас» на вопрос о пересчёте. */
  normDismissedKg?: number;
  createdAt: string;
};

export type Product = {
  id: ID;
  name: string;
  brand?: string;
  per100: Nutrients;
  unit: Unit;
  source: 'custom' | 'off' | 'base' | 'fatsecret' | 'catalog';
  barcode?: string;
};

export type RecipeIngredient = { productId: ID; name: string; per100: Nutrients; grams: number };
export type Recipe = {
  id: ID;
  name: string;
  ingredients: RecipeIngredient[];
  /** Вес готового блюда; если не взвешивали, равен сумме сырых. */
  cookedWeight: number;
  portionGrams: number;
  weighed: boolean;
  /** Сколько раз добавляли в дневник. */
  cooked: number;
};

export type DishItem = { kind: 'product' | 'recipe'; refId: ID; name: string; unit: Unit; per100: Nutrients; grams: number };
export type Dish = { id: ID; name: string; meal: Meal; askGrams: boolean; items: DishItem[] };

export type FoodEntry = {
  id: ID;
  date: DayKey;
  meal: Meal;
  createdAt: string;
  kind: 'product' | 'recipe';
  refId: ID;
  name: string;
  unit: Unit;
  grams: number;
  /** КБЖУ на 100 г на момент добавления: прошлые записи не меняются при правке продукта. */
  per100: Nutrients;
};

export type MealFeeling = { id: string; date: DayKey; meal: Meal; hungerBefore?: number; fullnessAfter?: number };

export type HabitSchedule = { type: 'daily' } | { type: 'weekdays'; days: number[] } | { type: 'perWeek'; times: number };
export type Habit = {
  id: ID;
  name: string;
  kind: 'check' | 'count';
  target?: number;
  step?: number;
  unit?: string;
  schedule: HabitSchedule;
  archived: boolean;
  order: number;
};
export type HabitLog = { id: string; habitId: ID; date: DayKey; value: number };

export type Muscle = 'legs' | 'glutes' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core';
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';
/** Как считать подход: вес и повторы, только повторы или секунды. */
export type Track = 'load' | 'reps' | 'time';
export type Exercise = {
  id: ID;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  restSec: number;
  weightStep: number;
  /** Базовое (многосуставное): отдых по умолчанию длиннее. */
  compound?: boolean;
  custom?: boolean;
  track?: Track;
};

export type PlanExercise = { exerciseId: ID; sets: number; repsMin: number; repsMax: number; startWeight?: number; note?: string };
export type PlanDay = { id: ID; title: string; weekdays: number[]; time?: string; items: PlanExercise[] };
/** Перенос или пропуск дня плана на конкретную дату. */
export type PlanOverride = { date: DayKey; planDayId: ID | null; skipped?: boolean };
export type TrainingPlan = {
  id: ID;
  createdAt: string;
  source: 'ai' | 'manual';
  model?: string;
  goal: Goal;
  weeks: number;
  deloadWeeks: number[];
  rationale: string;
  /** Длительность тренировки из анкеты, мин. */
  minutes?: number;
  days: PlanDay[];
  active: boolean;
  overrides?: PlanOverride[];
};

export type WorkoutSet = { exerciseId: ID; weight: number; reps: number; doneAt: string; warmup?: boolean };
export type Workout = {
  id: ID;
  date: DayKey;
  planDayId?: ID;
  title: string;
  startedAt: string;
  finishedAt?: string;
  sets: WorkoutSet[];
  feeling?: 'easy' | 'ok' | 'hard';
  note?: string;
  /** Ручная запись рабочего веса, без полноценной тренировки. */
  kind?: 'session' | 'log';
};

export type Measurement = { id: DayKey; date: DayKey; weightKg?: number; waistCm?: number; hipsCm?: number; chestCm?: number; neckCm?: number; };

/** Фото прогресса: в базе путь к файлу или старый data-URI. В резервную копию снимок кладётся как JPEG base64. */
export type ProgressPhoto = { id: ID; date: DayKey; data: string; createdAt: string };

export type AiRegion = 'sg' | 'us' | 'cn';
export type AiSettings = {
  region: AiRegion;
  baseUrl: string;
  model: string;
  features: { plan: boolean; progression: boolean };
  lastCheck?: { ok: boolean; at: string; ms?: number; error?: string };
};

export type RestSettings = {
  compound: number;
  isolation: number;
  between: number;
  /** Свой отдых для упражнения: exerciseId → секунды. */
  custom: Record<ID, number>;
  auto: boolean;
  warn: boolean;
  sound: boolean;
  notify: boolean;
};

export type StepsSource = 'manual' | 'samsung' | 'sensor';

export type AppSettings = {
  remindEvening: boolean;
  remindBackup: boolean;
  lastBackupAt?: string;
  waterGoal: number;
  stepsGoal: number;
  /** Откуда берутся шаги: Samsung Health, шагомер телефона или вручную. */
  stepsSource?: StepsSource;
  /** Компактные строки в длинных списках продуктов и упражнений. */
  compactLists?: boolean;
};
