import { getMeta, setMeta } from '../meta';
import { getStore, pauseDbNotify, resumeDbNotify, type Store, type TableName } from '../store';
import type { Exercise } from '../types';
import { catalogLength, catalogSlice } from './catalog';
import { BASE_EXERCISES } from './exercises';
import { BASE_PRODUCTS } from './products';

const SEED_VERSION = 2;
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
  const seeded = await getMeta<number>('seeded', 0);
  if (seeded < SEED_VERSION) {
    // Уже существующие записи не трогаем: после восстановления из копии там правки пользователя.
    await store.putMany('products', await missing(store, 'products', BASE_PRODUCTS));
    await store.putMany('exercises', await missing(store, 'exercises', BASE_EXERCISES));
    if (seeded >= 1) {
      for (const ex of BASE_EXERCISES) {
        const cur = await store.get<Exercise>('exercises', ex.id);
        if (cur && !cur.track && ex.track) await store.put('exercises', { ...cur, track: ex.track });
      }
    }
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
    const store = await getStore();
    const total = await catalogLength();
    const have = new Set((await store.listIndex('products')).map((r) => r.id));
    pauseDbNotify();
    try {
      for (let i = 0; i < total; i += 400) {
        // Уже лежащие карточки не перезаписываем: там могут быть правки пользователя.
        const slice = (await catalogSlice(i, i + 400)).filter((p) => !have.has(p.id));
        await store.putMany('products', slice);
        for (const p of slice) have.add(p.id);
        await new Promise((r) => setTimeout(r, 0));
      }
      await setMeta('catalogSeeded', CATALOG_VERSION);
    } finally {
      resumeDbNotify();
    }
  })().finally(() => {
    catalogRun = null;
  });
  return catalogRun;
}
