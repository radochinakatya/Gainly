import { getMeta, META, setMeta } from '../../../shared/db/meta';
import type { Nutrients } from '../../../shared/db/types';

export type FoodFilters = {
  minProtein?: number;
  maxKcal?: number;
  favoritesOnly?: boolean;
  mineOnly?: boolean;
  hideEatenToday?: boolean;
};

export const EMPTY_FILTERS: FoodFilters = {};

export const filtersActive = (f: FoodFilters) =>
  f.minProtein != null || f.maxKcal != null || !!f.favoritesOnly || !!f.mineOnly || !!f.hideEatenToday;

const MINE_SOURCES = new Set(['custom', 'off', 'fatsecret']);

/** Свои карточки: добавленные вручную и сохранённые из внешних баз. */
export const isMineSource = (source?: string) => !!source && MINE_SOURCES.has(source);

export function matchesMacros(per100: Nutrients, f: FoodFilters): boolean {
  if (f.minProtein != null && per100.protein < f.minProtein) return false;
  if (f.maxKcal != null && per100.kcal > f.maxKcal) return false;
  return true;
}

export function matchesFood(
  item: { id: string; per100: Nutrients; source?: string },
  f: FoodFilters,
  ctx: { favorites: Set<string>; eatenToday: Set<string> },
): boolean {
  if (!matchesMacros(item.per100, f)) return false;
  if (f.favoritesOnly && !ctx.favorites.has(item.id)) return false;
  if (f.mineOnly && !isMineSource(item.source)) return false;
  if (f.hideEatenToday && ctx.eatenToday.has(item.id)) return false;
  return true;
}

export type LastSearch = {
  query: string;
  tab: 'recent' | 'search' | 'mine' | 'recipes';
  filters: FoodFilters;
  collection?: 'protein' | 'favorites' | null;
};

export const DEFAULT_LAST_SEARCH: LastSearch = { query: '', tab: 'recent', filters: {}, collection: null };

export async function loadLastSearch(): Promise<LastSearch> {
  const saved = await getMeta<Partial<LastSearch>>(META.lastSearch, {});
  return { ...DEFAULT_LAST_SEARCH, ...saved, filters: { ...saved.filters } };
}

export async function saveLastSearch(s: LastSearch): Promise<void> {
  await setMeta(META.lastSearch, s);
}
