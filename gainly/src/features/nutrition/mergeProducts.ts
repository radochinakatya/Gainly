import { getStore } from '../../shared/db/store';
import type { Dish, FoodEntry, Product, Recipe } from '../../shared/db/types';
import { favoriteIds } from './repo';
import { setMeta } from '../../shared/db/meta';

const USER_SOURCES = new Set(['custom', 'off', 'fatsecret']);

export const productKey = (p: Pick<Product, 'name' | 'brand'>) =>
  `${p.name} ${p.brand ?? ''}`.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/** Свои продукты с тем же названием и брендом. Каталог не трогаем. */
export async function findDuplicateProducts(keep: Product): Promise<Product[]> {
  if (!USER_SOURCES.has(keep.source)) return [];
  const all = await (await getStore()).query<Product>('products');
  const key = productKey(keep);
  return all.filter((p) => p.id !== keep.id && USER_SOURCES.has(p.source) && productKey(p) === key);
}

/** Оставляет `keepId`, переносит ссылки с `dropId` и удаляет дубль. Записи дневника сохраняют свои КБЖУ. */
export async function mergeProducts(keepId: string, dropId: string): Promise<void> {
  if (keepId === dropId) return;
  const store = await getStore();
  const keep = await store.get<Product>('products', keepId);
  const drop = await store.get<Product>('products', dropId);
  if (!keep || !drop) throw new Error('Продукт не найден');
  if (!USER_SOURCES.has(keep.source) || !USER_SOURCES.has(drop.source)) throw new Error('Объединять можно только свои продукты');

  const entries = await store.query<FoodEntry>('foodEntries');
  await store.putMany(
    'foodEntries',
    entries.filter((e) => e.kind === 'product' && e.refId === dropId).map((e) => ({ ...e, refId: keepId })),
  );

  const recipes = await store.query<Recipe>('recipes');
  await store.putMany(
    'recipes',
    recipes
      .filter((r) => r.ingredients.some((i) => i.productId === dropId))
      .map((r) => ({
        ...r,
        ingredients: r.ingredients.map((i) => (i.productId === dropId ? { ...i, productId: keepId, name: keep.name } : i)),
      })),
  );

  const dishes = await store.query<Dish>('dishes');
  await store.putMany(
    'dishes',
    dishes
      .filter((d) => d.items.some((i) => i.kind === 'product' && i.refId === dropId))
      .map((d) => ({
        ...d,
        items: d.items.map((i) => (i.kind === 'product' && i.refId === dropId ? { ...i, refId: keepId, name: keep.name } : i)),
      })),
  );

  const favs = await favoriteIds();
  if (favs.includes(dropId)) {
    await setMeta('favorites', [...new Set(favs.map((id) => (id === dropId ? keepId : id)))]);
  }
  await store.remove('products', dropId);
}
