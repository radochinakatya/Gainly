import type { Meal, Nutrients, Unit } from '../../shared/db/types';

/** То, что можно положить в дневник: продукт или рецепт с КБЖУ на 100 г. */
export type FoodItem = {
  kind: 'product' | 'recipe';
  refId: string;
  name: string;
  unit: Unit;
  per100: Nutrients;
  /** Подсказка с граммами по умолчанию (для рецепта: порция). */
  defaultGrams: number;
  subtitle?: string;
};

export const MEALS: Meal[] = ['breakfast', 'lunch', 'snack', 'dinner'];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Завтрак', lunch: 'Обед', snack: 'Перекус', dinner: 'Ужин' };
export const MEAL_LOWER: Record<Meal, string> = { breakfast: 'завтрак', lunch: 'обед', snack: 'перекус', dinner: 'ужин' };
/** Родительный падеж: «из завтрака», «после ужина». */
export const MEAL_GEN: Record<Meal, string> = { breakfast: 'завтрака', lunch: 'обеда', snack: 'перекуса', dinner: 'ужина' };
export const MEAL_TIME: Record<Meal, string> = { breakfast: '8:00', lunch: '13:00', snack: '16:00', dinner: '19:00' };
export const MEAL_TINT: Record<Meal, string> = { breakfast: '#FFF1C2', lunch: '#DDEFD2', snack: '#FFE3C7', dinner: '#FFD9EA' };

/** Какой приём пищи сейчас по часам: подставляется по умолчанию при добавлении. */
export function mealByHour(hour: number): Meal {
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 18) return 'snack';
  return 'dinner';
}
