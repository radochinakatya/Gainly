import { getCatalogProducts } from '../../shared/db/seed/catalog';
import type { Product } from '../../shared/db/types';
import { customProducts, favoriteIds, getProduct } from './repo';

export type FoodCollection = 'protein' | 'favorites';

export const COLLECTION_LABEL: Record<FoodCollection, string> = {
  protein: 'Белок',
  favorites: 'Избранное',
};

/** Живая подборка: список пересчитывается при каждом открытии. */
export async function loadCollection(kind: FoodCollection, limit = 40): Promise<Product[]> {
  if (kind === 'favorites') {
    const ids = await favoriteIds();
    return (await Promise.all(ids.map((id) => getProduct(id)))).filter((p): p is Product => !!p);
  }
  const [mine, catalog] = await Promise.all([customProducts(), getCatalogProducts()]);
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const p of [...mine, ...catalog]) {
    if (p.per100.protein < 15 || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
