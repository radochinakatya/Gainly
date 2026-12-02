import type { FoodEntry, Macros, Nutrients, RecipeIngredient } from '../db/types';

export const ZERO: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };

/** КБЖУ порции: per100 × граммы / 100 (без округления, округляем только при показе). */
export function scale(per100: Nutrients, grams: number): Nutrients {
  const k = grams / 100;
  return { kcal: per100.kcal * k, protein: per100.protein * k, fat: per100.fat * k, carbs: per100.carbs * k, fiber: per100.fiber * k };
}

export function sum(list: Nutrients[]): Nutrients {
  return list.reduce<Nutrients>(
    (t, n) => ({ kcal: t.kcal + n.kcal, protein: t.protein + n.protein, fat: t.fat + n.fat, carbs: t.carbs + n.carbs, fiber: t.fiber + n.fiber }),
    { ...ZERO },
  );
}

export const entryNutrients = (e: Pick<FoodEntry, 'per100' | 'grams'>): Nutrients => scale(e.per100, e.grams);
export const totalOf = (entries: Pick<FoodEntry, 'per100' | 'grams'>[]): Nutrients => sum(entries.map(entryNutrients));

export const toMacros = (n: Nutrients): Macros => ({ kcal: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs });

/** Калории по БЖУ: 4·Б + 9·Ж + 4·У. */
export const kcalFromMacros = (p: number, f: number, c: number) => Math.round(p * 4 + f * 9 + c * 4);

/** Проверка упаковки: |4Б + 9Ж + 4У − ккал| ≤ max(15, 8% от ккал). */
export function checkKcal(kcal: number, p: number, f: number, c: number) {
  const calc = kcalFromMacros(p, f, c);
  const ok = kcal > 0 && Math.abs(calc - kcal) <= Math.max(15, kcal * 0.08);
  return { calc, ok };
}

/** Сумма сырых ингредиентов. */
export const rawTotal = (items: Pick<RecipeIngredient, 'per100' | 'grams'>[]): Nutrients => sum(items.map((i) => scale(i.per100, i.grams)));
export const rawWeight = (items: Pick<RecipeIngredient, 'grams'>[]) => items.reduce((t, i) => t + i.grams, 0);

/** КБЖУ рецепта на 100 г готового блюда: сумма сырых / вес готового × 100. */
export function recipePer100(items: Pick<RecipeIngredient, 'per100' | 'grams'>[], cookedWeight: number): Nutrients {
  const raw = rawTotal(items);
  const k = cookedWeight > 0 ? 100 / cookedWeight : 0;
  return { kcal: raw.kcal * k, protein: raw.protein * k, fat: raw.fat * k, carbs: raw.carbs * k, fiber: raw.fiber * k };
}
