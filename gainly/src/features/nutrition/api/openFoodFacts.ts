import type { Product } from '../../../shared/db/types';
import { uid } from '../../../shared/lib/id';

const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_ru,brands,nutriments,quantity';
// Open Food Facts просит представляться; личных данных здесь нет.
const HEADERS = { 'User-Agent': 'Gainly/1.0 (nutrition tracker)' };

type OffProduct = {
  code?: string;
  product_name?: string;
  product_name_ru?: string;
  brands?: string;
  nutriments?: Record<string, number | string | undefined>;
};

const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};

/** Карточка Open Food Facts → продукт приложения. Без названия или калорий продукт бесполезен: возвращаем null. */
export function fromOff(p: OffProduct): Product | null {
  const name = (p.product_name_ru || p.product_name || '').trim();
  const n = p.nutriments ?? {};
  const kcal = num(n['energy-kcal_100g']) || (num(n['energy_100g']) ? num(n['energy_100g']) / 4.184 : 0);
  if (!name || !kcal) return null;
  return {
    id: p.code ? `off-${p.code}` : uid(),
    name,
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    barcode: p.code,
    unit: 'g',
    source: 'off',
    per100: {
      kcal: Math.round(kcal),
      protein: Math.round(num(n['proteins_100g']) * 10) / 10,
      fat: Math.round(num(n['fat_100g']) * 10) / 10,
      carbs: Math.round(num(n['carbohydrates_100g']) * 10) / 10,
      fiber: Math.round(num(n['fiber_100g']) * 10) / 10,
    },
  };
}

type Fetch = typeof fetch;

/** Поиск по названию. Сетевые ошибки пробрасываем: экран покажет «нет связи» и оставит локальные результаты. */
export async function searchOff(query: string, opts: { fetchImpl?: Fetch; signal?: AbortSignal; pageSize?: number } = {}): Promise<Product[]> {
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&lc=ru&page_size=${opts.pageSize ?? 15}&fields=${FIELDS}`;
  const res = await (opts.fetchImpl ?? fetch)(url, { headers: HEADERS, signal: opts.signal });
  if (!res.ok) throw new Error(`OFF ${res.status}`);
  const body = (await res.json()) as { products?: OffProduct[] };
  return (body.products ?? []).map(fromOff).filter((p): p is Product => !!p);
}

/** Поиск по штрихкоду. */
export async function lookupBarcode(code: string, opts: { fetchImpl?: Fetch; signal?: AbortSignal } = {}): Promise<Product | null> {
  const res = await (opts.fetchImpl ?? fetch)(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { headers: HEADERS, signal: opts.signal });
  if (!res.ok) return null;
  const body = (await res.json()) as { status?: number; product?: OffProduct };
  return body.status === 1 && body.product ? fromOff({ ...body.product, code: body.product.code ?? code }) : null;
}
