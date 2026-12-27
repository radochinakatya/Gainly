import { MemoryStore } from '../memoryStore';
import { getStore, setStore } from '../store';
import type { Product } from '../types';
import { getMeta, setMeta } from '../meta';
import { searchProducts } from '../../../features/nutrition/repo';
import { buildBackup } from '../../../features/data/backup';
import { catalogId, getCatalogProducts } from './catalog';
import { ensureCatalog, ensureSeed } from './index';

beforeEach(() => setStore(new MemoryStore()));

describe('встроенный каталог продуктов', () => {
  it('большой, с корректными КБЖУ и уникальными id', async () => {
    const CATALOG_PRODUCTS = await getCatalogProducts();
    expect(CATALOG_PRODUCTS.length).toBeGreaterThan(5000);
    expect(new Set(CATALOG_PRODUCTS.map((p) => p.id)).size).toBe(CATALOG_PRODUCTS.length);
    for (const p of CATALOG_PRODUCTS) {
      expect(p.per100.kcal).toBeGreaterThanOrEqual(0);
      expect(p.per100.kcal).toBeLessThanOrEqual(1000);
      expect(p.source).toBe('catalog');
    }
  });
  it('id устойчив: по штрихкоду или по названию и бренду', () => {
    expect(catalogId('x', 'y', '123')).toBe('cat-123');
    expect(catalogId('Хлеб', 'Аютинский', '')).toBe(catalogId('Хлеб', 'Аютинский', ''));
  });
  it('ensureSeed кладёт каталог один раз, поиск находит Teos, Аютинский и Табрис', async () => {
    await ensureSeed();
    await ensureCatalog();
    expect(await getMeta<number>('catalogSeeded', 0)).toBe(2);
    for (const q of ['teos греческий', 'аютинский', 'табрис'])
      expect((await searchProducts(q)).length).toBeGreaterThan(0);
    const cottage = await searchProducts('творог');
    const cottage5 = await searchProducts('творог 5');
    expect(cottage.length).toBeGreaterThan(cottage5.length);
    expect(cottage5[0]?.name).toMatch(/5/);
    await ensureSeed();
    await ensureCatalog();
  });
  it('повторная загрузка каталога не затирает правку продукта', async () => {
    await ensureSeed();
    await ensureCatalog();
    const store = await getStore();
    const [first] = await store.query<Product>('products', { eq: { source: 'catalog' }, limit: 1 });
    await store.put('products', { ...first, name: 'Моя правка' });
    await setMeta('catalogSeeded', 0);
    await ensureCatalog();
    expect((await store.get<Product>('products', first.id))?.name).toBe('Моя правка');
  });
  it('резервная копия не раздувается каталогом', async () => {
    await ensureSeed();
    await ensureCatalog();
    const b = await buildBackup();
    expect((b.tables.products as Product[]).some((p) => p.source === 'catalog')).toBe(false);
  });
});
