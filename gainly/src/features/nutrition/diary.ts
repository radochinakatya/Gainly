import { getMeta, setMeta , getAppSettings } from '../../shared/db/meta';
import type { DayKey, FoodEntry, Macros, Meal, MealFeeling, Nutrients, Profile } from '../../shared/db/types';
import { addDays, today, weekDays } from '../../shared/lib/dates';
import { sum, totalOf, entryNutrients } from '../../shared/lib/macros';
import { WATER_ID } from '../habits/lib/habits';
import { getValue } from '../habits/repo';
import { fiberNorm } from '../profile/lib/calcNorm';
import { getProfile, normFor } from '../profile/repo';
import { latestOf, listMeasurements } from '../progress/repo';
import { proteinHint, type ProteinHint } from './lib/hint';
import { entriesBetween, entriesForDay, feelingsForDay, recentItems, suggestDish, type DishSuggestion } from './repo';
import { MEALS, mealByHour, type FoodItem } from './types';

export type MealBlock = { meal: Meal; entries: FoodEntry[]; total: Nutrients; feeling?: MealFeeling; firstTime?: string };

export type Diary = {
  date: DayKey;
  profile: Profile | null;
  norm: Macros;
  fiberNorm: number;
  eaten: Nutrients;
  meals: MealBlock[];
  water: number;
  waterGoal: number;
  /** Дни недели, в которые есть записи (зелёная точка). */
  markedDays: Set<DayKey>;
  hint?: ProteinHint;
  /** Что предложить добавить в текущий приём пищи, пока он пуст. */
  suggestMeal: Meal;
  suggestions: FoodItem[];
  suggestionsForProtein: boolean;
  dishSuggestion?: DishSuggestion;
  yesterdayMeals: Meal[];
};

export const DISH_HIDE_KEY = 'dishHiddenUntil';

export function mealTotals(entries: FoodEntry[]): MealBlock[] {
  return MEALS.map((meal) => {
    const list = entries.filter((e) => e.meal === meal);
    return { meal, entries: list, total: totalOf(list), firstTime: list[0]?.createdAt };
  });
}

/** Что осталось добрать и чем: подсказки «Подойдёт под остаток». */
export function pickSuggestions(items: FoodItem[], missingProtein: number, remainingKcal: number): { items: FoodItem[]; forProtein: boolean } {
  if (missingProtein > 0) {
    const fit = items.filter((i) => i.per100.protein >= 8 && i.per100.kcal * (i.defaultGrams / 100) <= remainingKcal);
    if (fit.length) return { items: fit.slice(0, 3), forProtein: true };
  }
  return { items: items.slice(0, 3), forProtein: false };
}

export async function loadDiary(date: DayKey = today(), now = new Date()): Promise<Diary> {
  const [profile, measures, entries, feelings, settings, water] = await Promise.all([
    getProfile(),
    listMeasurements(),
    entriesForDay(date),
    feelingsForDay(date),
    getAppSettings(),
    getValue(WATER_ID, date),
  ]);
  const weight = latestOf(measures, 'weightKg')?.value ?? 60;
  const norm = profile ? normFor(profile, weight, now) : { kcal: 2000, protein: 100, fat: 60, carbs: 250 };
  const eaten = totalOf(entries);
  const week = weekDays(date);
  const weekEntries = await entriesBetween(week[0], week[6]);
  const yesterday = await entriesForDay(addDays(date, -1));

  const missing = Math.max(0, norm.protein - eaten.protein);
  const remaining = Math.max(0, norm.kcal - eaten.kcal);
  const suggestMeal = mealByHour(now.getHours());
  const blocks = mealTotals(entries).map((b) => ({ ...b, feeling: feelings.find((f) => f.meal === b.meal) }));
  const current = blocks.find((b) => b.meal === suggestMeal);
  const eatenToday = new Set(entries.map((e) => `${e.kind}:${e.refId}`));
  const hist = current && current.entries.length === 0 ? await recentItems(suggestMeal, 12) : { items: [] as FoodItem[], forMeal: false };
  const recent = hist.forMeal ? hist.items.filter((i) => !eatenToday.has(`${i.kind}:${i.refId}`)) : [];
  const picked = pickSuggestions(recent, missing, remaining);
  const hiddenUntil = await getMeta<string>(DISH_HIDE_KEY, '');

  return {
    date,
    profile,
    norm,
    fiberNorm: fiberNorm(norm.kcal),
    eaten,
    meals: blocks,
    water,
    waterGoal: settings.waterGoal,
    markedDays: new Set(weekEntries.map((e) => e.date)),
    hint: missing > 0 && remaining > 0 ? proteinHint(missing, remaining, (await recentItems(undefined, 20)).items) : undefined,
    suggestMeal,
    suggestions: picked.items,
    suggestionsForProtein: picked.forProtein,
    dishSuggestion: hiddenUntil >= today() ? undefined : await suggestDish(date),
    yesterdayMeals: MEALS.filter((m) => yesterday.some((e) => e.meal === m)),
  };
}

export const hideDishSuggestion = () => setMeta(DISH_HIDE_KEY, addDays(today(), 7));

/** «ещё 28 г» / «норма» / «больше на 5 г» под полоской нутриента. */
export function restText(value: number, norm: number): string {
  const rest = Math.round(norm) - Math.round(value);
  return rest > 0 ? `ещё ${rest} г` : rest === 0 ? 'норма' : `больше на ${-rest} г`;
}

export const sumNutrients = sum;
export const nutrientsOf = entryNutrients;
