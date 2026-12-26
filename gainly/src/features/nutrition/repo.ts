import { getMeta, setMeta } from '../../shared/db/meta';
import { getProductsStamp, getStore, useDbVersion } from '../../shared/db/store';
import type { DayKey, Dish, DishItem, FoodEntry, Meal, MealFeeling, Product, Recipe } from '../../shared/db/types';
import { addDays, today } from '../../shared/lib/dates';
import { uid } from '../../shared/lib/id';
import { recipePer100 } from '../../shared/lib/macros';
import { compareRu } from '../../shared/lib/compareRu';
import { searchRank } from './lib/searchText';
import type { FoodItem } from './types';

/** Нижний регистр и «е» вместо «ё»: чтобы поиск не зависел от написания. */
export const normText = (s: string) => s.toLowerCase().replace(/ё/g, 'е').trim();

// ---------- продукты ----------

export const productItem = (p: Product): FoodItem => ({
  kind: 'product',
  refId: p.id,
  name: p.brand ? `${p.name}, ${p.brand}` : p.name,
  unit: p.unit,
  per100: p.per100,
  defaultGrams: 100,
});

export const recipeItem = (r: Recipe): FoodItem => ({
  kind: 'recipe',
  refId: r.id,
  name: r.name,
  unit: 'g',
  per100: recipePer100(r.ingredients, r.cookedWeight),
  defaultGrams: r.portionGrams,
  subtitle: `порция ${Math.round(r.portionGrams)} г`,
});

export async function getProduct(id: string) {
  return (await getStore()).get<Product>('products', id);
}
export async function saveProduct(p: Product) {
  await (await getStore()).put('products', p);
}
type ProductIndex = { id: string; name: string; brand?: string };

/**
 * Для поиска держим только id и названия, без полного JSON каждой карточки.
 * Кэш сбрасывается, когда меняется таблица продуктов.
 */
let cache: { store: unknown; stamp: number; count: number; list: ProductIndex[] } | null = null;
let loading: Promise<ProductIndex[]> | null = null;

async function productIndex(): Promise<ProductIndex[]> {
  const store = await getStore();
  const stamp = getProductsStamp();
  const count = await store.count('products');
  if (cache && cache.store === store && cache.stamp === stamp && cache.count === count) return cache.list;
  if (!loading) {
    loading = store
      .listIndex('products')
      .then((rows) => {
        const list = rows
          .map((r) => ({ id: r.id, name: String(r.name ?? ''), ...(r.brand ? { brand: String(r.brand) } : {}) }))
          .sort((a, b) => compareRu(a.name, b.name));
        cache = { store, stamp, count, list };
        return list;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

async function productsByIds(ids: string[]): Promise<Product[]> {
  const store = await getStore();
  const rows = await Promise.all(ids.map((id) => store.get<Product>('products', id)));
  return rows.filter((p): p is Product => !!p);
}

/** Первые карточки по алфавиту: пустой поиск не разбирает весь каталог. */
export async function previewProducts(limit = 60): Promise<Product[]> {
  return (await getStore()).query<Product>('products', { orderBy: 'name', limit });
}

/** Все продукты: для редких полных обходов. Поиск этим больше не пользуется. */
export async function allProducts(): Promise<Product[]> {
  return (await getStore()).query<Product>('products', { orderBy: 'name' });
}

/** Греет индекс поиска сразу после запуска, чтобы первая буква не ждала базу. */
export const warmProducts = () => void productIndex().catch(() => undefined);

let usageCache: { v: number; map: Map<string, number> } | null = null;
async function usageCached() {
  const v = useDbVersion.getState().version;
  if (usageCache?.v === v) return usageCache.map;
  const map = await usageCounts();
  usageCache = { v, map };
  return map;
}

/** Поиск по локальной базе: учитывает формы слов и порядок («малиновое варенье» найдёт «Варенье из малины»). */
export async function searchProducts(text: string): Promise<Product[]> {
  if (!text.trim()) return previewProducts();
  const used = await usageCached();
  const ranked = searchRank(
    await productIndex(),
    text,
    (p) => `${p.name} ${p.brand ?? ''}`,
    (a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0) || a.name.length - b.name.length,
  );
  return productsByIds(ranked.map((p) => p.id));
}

/** Карточка по точному названию: для подсказки белка без чтения всего каталога. */
export async function findProductByName(name: string) {
  return (await (await getStore()).query<Product>('products', { eq: { name }, limit: 1 }))[0];
}

export async function findByBarcode(code: string) {
  return (await (await getStore()).query<Product>('products', { eq: { barcode: code }, limit: 1 }))[0];
}

/** «Моё»: свои продукты, добавленные из Open Food Facts, и избранное. */
export async function customProducts() {
  const s = await getStore();
  const [custom, off, fsp, favs] = await Promise.all([
    s.query<Product>('products', { eq: { source: 'custom' }, orderBy: 'name' }),
    s.query<Product>('products', { eq: { source: 'off' }, orderBy: 'name' }),
    s.query<Product>('products', { eq: { source: 'fatsecret' }, orderBy: 'name' }),
    favoriteIds(),
  ]);
  const favProducts = (await Promise.all(favs.map((id) => s.get<Product>('products', id)))).filter((p): p is Product => !!p);
  const seen = new Set<string>();
  return [...favProducts, ...custom, ...off, ...fsp].filter((p) => !seen.has(p.id) && !!seen.add(p.id));
}

// ---------- рецепты ----------

export async function listRecipes() {
  return (await getStore()).query<Recipe>('recipes', { orderBy: 'name' });
}
export async function getRecipe(id: string) {
  return (await getStore()).get<Recipe>('recipes', id);
}
export async function saveRecipe(r: Recipe) {
  await (await getStore()).put('recipes', r);
}
export async function deleteRecipe(id: string) {
  await (await getStore()).remove('recipes', id);
}

// ---------- блюда ----------

export async function listDishes() {
  return (await getStore()).query<Dish>('dishes', { orderBy: 'name' });
}
export async function getDish(id: string) {
  return (await getStore()).get<Dish>('dishes', id);
}
export async function saveDish(d: Dish) {
  await (await getStore()).put('dishes', d);
}
export async function deleteDish(id: string) {
  await (await getStore()).remove('dishes', id);
}

/** Берёт свежие КБЖУ продукта/рецепта, а если его удалили — то, что сохранено в блюде. */
async function resolveDishItem(it: DishItem): Promise<DishItem> {
  const fresh = await itemFor(it.kind, it.refId);
  return fresh ? { ...it, name: fresh.name, per100: fresh.per100, unit: fresh.unit } : it;
}

export async function itemFor(kind: 'product' | 'recipe', id: string): Promise<FoodItem | undefined> {
  if (kind === 'recipe') {
    const r = await getRecipe(id);
    return r ? recipeItem(r) : undefined;
  }
  const p = await getProduct(id);
  return p ? productItem(p) : undefined;
}

// ---------- дневник ----------

export async function entriesForDay(date: DayKey) {
  const list = await (await getStore()).query<FoodEntry>('foodEntries', { eq: { date } });
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function entriesBetween(from: DayKey, to: DayKey) {
  return (await getStore()).query<FoodEntry>('foodEntries', { gte: { date: from }, lte: { date: to } });
}

export async function getEntry(id: string) {
  return (await getStore()).get<FoodEntry>('foodEntries', id);
}

export function makeEntry(item: FoodItem, grams: number, date: DayKey, meal: Meal, now = new Date()): FoodEntry {
  return {
    id: uid(),
    date,
    meal,
    createdAt: now.toISOString(),
    kind: item.kind,
    refId: item.refId,
    name: item.name,
    unit: item.unit,
    grams,
    per100: item.per100,
  };
}

export async function addEntry(item: FoodItem, grams: number, date: DayKey, meal: Meal): Promise<FoodEntry> {
  const store = await getStore();
  const entry = makeEntry(item, grams, date, meal);
  await store.put('foodEntries', entry);
  if (item.kind === 'recipe') {
    const r = await getRecipe(item.refId);
    if (r) await saveRecipe({ ...r, cooked: r.cooked + 1 });
  }
  return entry;
}

export async function updateEntry(e: FoodEntry) {
  await (await getStore()).put('foodEntries', e);
}
export async function deleteEntry(id: string) {
  await (await getStore()).remove('foodEntries', id);
}

/** Копирует один приём пищи с другого дня («Ужин как вчера»). Возвращает, сколько записей добавлено. */
export async function copyMeal(fromDate: DayKey, toDate: DayKey, meal: Meal): Promise<number> {
  const store = await getStore();
  const src = (await entriesForDay(fromDate)).filter((e) => e.meal === meal);
  const now = Date.now();
  await store.putMany(
    'foodEntries',
    src.map((e, i) => ({ ...e, id: uid(), date: toDate, createdAt: new Date(now + i).toISOString() })),
  );
  return src.length;
}

/** «Скопировать день»: вчерашние записи — в сегодняшний день. */
export async function copyDay(fromDate: DayKey, toDate: DayKey): Promise<number> {
  const store = await getStore();
  const src = await entriesForDay(fromDate);
  const now = Date.now();
  await store.putMany(
    'foodEntries',
    src.map((e, i) => ({ ...e, id: uid(), date: toDate, createdAt: new Date(now + i).toISOString() })),
  );
  return src.length;
}

/** Блюдо попадает в дневник отдельными строками по продуктам. */
export async function addDish(dish: Dish, date: DayKey, meal: Meal, grams?: Record<number, number>): Promise<FoodEntry[]> {
  const store = await getStore();
  const now = Date.now();
  const entries: FoodEntry[] = [];
  for (const [i, raw] of dish.items.entries()) {
    const it = await resolveDishItem(raw);
    entries.push({
      id: uid(),
      date,
      meal,
      createdAt: new Date(now + i).toISOString(),
      kind: it.kind,
      refId: it.refId,
      name: it.name,
      unit: it.unit,
      grams: grams?.[i] ?? it.grams,
      per100: it.per100,
    });
  }
  await store.putMany('foodEntries', entries);
  return entries;
}

// ---------- недавние и частые ----------

type Usage = { item: FoodItem; count: number; last: string };

async function recentUsage(days = 45, meal?: Meal): Promise<Usage[]> {
  const entries = await entriesBetween(addDays(today(), -days), today());
  const map = new Map<string, Usage>();
  for (const e of entries) {
    if (meal && e.meal !== meal) continue;
    const key = `${e.kind}:${e.refId}`;
    const cur = map.get(key);
    const item: FoodItem = { kind: e.kind, refId: e.refId, name: e.name, unit: e.unit, per100: e.per100, defaultGrams: e.grams };
    if (!cur) map.set(key, { item, count: 1, last: e.createdAt });
    else {
      cur.count += 1;
      if (e.createdAt > cur.last) {
        cur.last = e.createdAt;
        cur.item = item;
      }
    }
  }
  return [...map.values()];
}

/** Сколько раз каждый продукт попадал в дневник за последние полтора месяца. */
export async function usageCounts(): Promise<Map<string, number>> {
  return new Map((await recentUsage()).map((u) => [u.item.refId, u.count]));
}

/** Недавнее: чаще всего на этот приём пищи, затем по свежести. */
export async function recentItems(meal?: Meal, limit = 12): Promise<{ items: FoodItem[]; forMeal: boolean }> {
  const forMeal = meal ? await recentUsage(45, meal) : [];
  const rows = forMeal.length ? forMeal : await recentUsage();
  rows.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
  return { items: rows.slice(0, limit).map((u) => u.item), forMeal: forMeal.length > 0 };
}

// ---------- «Сохранить как блюдо?» ----------

export type DishSuggestion = { meal: Meal; days: number; dates: DayKey[]; items: DishItem[] };

/** Находит приём пищи, который за неделю повторился ≥ 3 раза одним и тем же набором продуктов. */
export async function suggestDish(date: DayKey = today()): Promise<DishSuggestion | undefined> {
  const entries = await entriesBetween(addDays(date, -6), date);
  const dishes = await listDishes();
  const groups = new Map<string, FoodEntry[]>();
  for (const e of entries) {
    const k = `${e.date}|${e.meal}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const bySig = new Map<string, { meal: Meal; list: FoodEntry[][] }>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sig = `${list[0].meal}:${list.map((e) => e.refId).sort().join(',')}`;
    const cur = bySig.get(sig) ?? { meal: list[0].meal, list: [] };
    cur.list.push(list);
    bySig.set(sig, cur);
  }
  const known = new Set(dishes.map((d) => `${d.meal}:${d.items.map((i) => i.refId).sort().join(',')}`));
  const best = [...bySig.entries()].filter(([sig, v]) => v.list.length >= 3 && !known.has(sig)).sort((a, b) => b[1].list.length - a[1].list.length)[0];
  if (!best) return undefined;
  const [, { meal, list }] = best;
  const items: DishItem[] = list[0].map((e) => {
    const same = list.map((g) => g.find((x) => x.refId === e.refId)!);
    const avg = same.reduce((t, x) => t + x.grams, 0) / same.length;
    return { kind: e.kind, refId: e.refId, name: e.name, unit: e.unit, per100: e.per100, grams: Math.round(avg / 5) * 5 };
  });
  return { meal, days: list.length, dates: list.map((g) => g[0].date).sort(), items };
}

// ---------- голод и сытость ----------

export const feelingId = (date: DayKey, meal: Meal) => `${date}|${meal}`;

export async function getFeeling(date: DayKey, meal: Meal) {
  return (await getStore()).get<MealFeeling>('mealFeelings', feelingId(date, meal));
}
export async function feelingsForDay(date: DayKey) {
  return (await getStore()).query<MealFeeling>('mealFeelings', { eq: { date } });
}
export async function saveFeeling(f: Omit<MealFeeling, 'id'>) {
  const prev = await getFeeling(f.date, f.meal);
  await (await getStore()).put('mealFeelings', { ...prev, ...f, id: feelingId(f.date, f.meal) });
}

// ---------- избранное ----------

const FAV_KEY = 'favorites';
export const favoriteIds = () => getMeta<string[]>(FAV_KEY, []);
export async function toggleFavorite(id: string): Promise<boolean> {
  const ids = await favoriteIds();
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  await setMeta(FAV_KEY, next);
  return next.includes(id);
}
