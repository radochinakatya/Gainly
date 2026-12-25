import { getCatalogProducts } from '../../../shared/db/seed/catalog';
import { searchRank } from './searchText';

describe('поиск по встроенному каталогу', () => {
  it('быстрый и находит разные формы слов', async () => {
    const CATALOG_PRODUCTS = await getCatalogProducts();
    const run = (q: string) => searchRank(CATALOG_PRODUCTS, q, (p) => `${p.name} ${p.brand ?? ''}`);
    const t = Date.now();
    const jam = run('малиновое варенье');
    const ms = Date.now() - t;
    expect(ms).toBeLessThan(1500);
    expect(jam.length).toBeGreaterThan(0);
    expect(jam.slice(0, 5).every((p) => /малин/i.test(p.name))).toBe(true);
    expect(run('греческий йогурт теос').some((p) => /teos/i.test(p.name + (p.brand ?? '')))).toBe(
      true,
    );
    expect(run('аютинский').length).toBeGreaterThan(0);
    expect(run('куриная грудка').length).toBeGreaterThan(3);
  });
});
