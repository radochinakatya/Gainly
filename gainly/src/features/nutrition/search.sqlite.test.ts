import { SqliteStore } from '../../shared/db/client';
import { ensureCatalog, ensureSeed } from '../../shared/db/seed';
import { setStore } from '../../shared/db/store';
import { searchProducts } from './repo';

jest.mock('expo-sqlite', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite');
  return {
    openDatabaseAsync: async () => {
      const db = new DatabaseSync(':memory:');
      return {
        execAsync: async (sql: string) => db.exec(sql),
        runAsync: async (sql: string, params: unknown[] = []) => db.prepare(sql).run(...params),
        getAllAsync: async (sql: string, params: unknown[] = []) => db.prepare(sql).all(...params),
        getFirstAsync: async (sql: string, params: unknown[] = []) => db.prepare(sql).get(...params) ?? null,
        withTransactionAsync: async (fn: () => Promise<void>) => {
          db.exec('BEGIN');
          try {
            await fn();
            db.exec('COMMIT');
          } catch (e) {
            db.exec('ROLLBACK');
            throw e;
          }
        },
        closeAsync: async () => db.close(),
      };
    },
    backupDatabaseAsync: async () => undefined,
  };
});

describe('поиск продуктов в SQLite', () => {
  it('уточнение запроса сужает выдачу по каталогу', async () => {
    const store = await SqliteStore.open('search-products.db');
    setStore(store);
    await ensureSeed();
    await ensureCatalog();
    const cottage = await searchProducts('творог');
    const cottage5 = await searchProducts('творог 5');
    expect(cottage.length).toBeGreaterThan(100);
    expect(cottage5.length).toBeGreaterThan(0);
    expect(cottage5.length).toBeLessThan(cottage.length);
    expect(cottage5[0]?.name).toMatch(/5/);
  }, 120000);
});
