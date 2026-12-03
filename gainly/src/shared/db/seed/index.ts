import { getMeta, setMeta } from '../meta';
import { getStore, type Store, type TableName } from '../store';
import { BASE_EXERCISES } from './exercises';
import { BASE_PRODUCTS } from './products';

const SEED_VERSION = 1;
/** Растёт, когда каталог пересобран: новые продукты добавляются, правки пользователя в «Моё» не трогаются. */
const CATALOG_VERSION = 2;

async function missing<T extends { id: string }>(
  store: Store,
  table: TableName,
  docs: T[],
): Promise<T[]> {
  const have = await Promise.all(docs.map((d) => store.get(table, d.id)));
  return docs.filter((_, i) => !have[i]);
}

/** Кладёт встроенные продукты и упражнения при первом запуске (повторно ничего не трогает). */
export async function ensureSeed(): Promise<void> {
  const store = await getStore();
  if ((await getMeta<number>('seeded', 0)) < SEED_VERSION) {
    // Уже существующие записи не трогаем: после восстановления из копии там правки пользователя.
    await store.putMany('products', await missing(store, 'products', BASE_PRODUCTS));
    await store.putMany('exercises', await missing(store, 'exercises', BASE_EXERCISES));
    await setMeta('seeded', SEED_VERSION);
  }
}

let catalogRun: Promise<void> | null = null;

/**
 * Кладёт встроенный каталог порциями и не держит запуск приложения: поиск работает с тем, что уже загружено,
 * а остальное дозагружается в фоне (первый запуск — несколько секунд). Повторно ничего не делает.
 */
export function ensureCatalog(): Promise<void> {
  catalogRun ??= (async () => {
    if ((await getMeta<number>('catalogSeeded', 0)) >= CATALOG_VERSION) return;
    // Динамический импорт: 1.7 МБ JSON и 17 тысяч карточек не разбираются, пока открывается корневой экран.
    const { catalogLength, catalogSlice } = await import('./catalog');
    const store = await getStore();
    const total = catalogLength();
    for (let i = 0; i < total; i += 400) {
      await store.putMany('products', catalogSlice(i, i + 400));
      await new Promise((r) => setTimeout(r, 0));
    }
    await setMeta('catalogSeeded', CATALOG_VERSION);
  })().finally(() => {
    catalogRun = null;
  });
  return catalogRun;
}
