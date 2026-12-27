import { SqliteStore } from './client';
import { MemoryStore } from './memoryStore';
import type { Store } from './store';

// Настоящий SQLite из Node вместо нативного expo-sqlite: проверяем наш SQL, а не заглушку.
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
      };
    },
  };
});

const entry = (id: string, date: string, meal: string, extra: object = {}) => ({ id, date, meal, createdAt: `${date}T10:00:00Z`, name: `Творог «${id}» "5%"`, grams: 100, ...extra });

describe.each([
  ['MemoryStore', async (): Promise<Store> => new MemoryStore()],
  ['SqliteStore (настоящий SQLite)', async (): Promise<Store> => SqliteStore.open()],
])('%s: одинаковое поведение', (_name, make) => {
  let s: Store;
  beforeEach(async () => {
    s = await make();
  });

  it('put / get / replace / remove', async () => {
    await s.put('foodEntries', entry('a', '2026-10-29', 'lunch'));
    expect(await s.get('foodEntries', 'a')).toMatchObject({ id: 'a', name: 'Творог «a» "5%"' });
    await s.put('foodEntries', entry('b', '2026-10-29', 'lunch'));
    expect((await s.getMany('foodEntries', ['b', 'missing', 'a'])).map((d) => d.id)).toEqual(['b', 'a']);
    await s.remove('foodEntries', 'b');
    await s.put('foodEntries', entry('a', '2026-10-29', 'dinner', { grams: 250 }));
    expect(await s.get('foodEntries', 'a')).toMatchObject({ meal: 'dinner', grams: 250 });
    expect(await s.count('foodEntries')).toBe(1);
    await s.remove('foodEntries', 'a');
    expect(await s.get('foodEntries', 'a')).toBeUndefined();
  });

  it('eq / gte / lte по индексным полям и сочетания', async () => {
    await s.putMany('foodEntries', [entry('1', '2026-10-27', 'lunch'), entry('2', '2026-10-28', 'lunch'), entry('3', '2026-10-29', 'dinner'), entry('4', '2026-10-29', 'lunch')]);
    const ids = async (q: object) => (await s.query('foodEntries', { ...q, orderBy: 'date' })).map((d) => d.id).sort();
    expect(await ids({ eq: { date: '2026-10-29' } })).toEqual(['3', '4']);
    expect(await ids({ eq: { meal: 'lunch' } })).toEqual(['1', '2', '4']);
    expect(await ids({ gte: { date: '2026-10-28' }, lte: { date: '2026-10-29' } })).toEqual(['2', '3', '4']);
    expect(await ids({ eq: { meal: 'lunch' }, gte: { date: '2026-10-28' } })).toEqual(['2', '4']);
  });

  it('сортировка по возрастанию и убыванию, limit', async () => {
    await s.putMany('measurements', [{ id: '2026-10-02', date: '2026-10-02' }, { id: '2026-10-01', date: '2026-10-01' }, { id: '2026-10-03', date: '2026-10-03' }]);
    expect((await s.query('measurements', { orderBy: 'date' })).map((d) => d.id)).toEqual(['2026-10-01', '2026-10-02', '2026-10-03']);
    expect((await s.query('measurements', { orderBy: 'date', desc: true, limit: 2 })).map((d) => d.id)).toEqual(['2026-10-03', '2026-10-02']);
  });

  it('пустые значения идут в конец и в desc, и в asc', async () => {
    await s.putMany('workouts', [
      { id: 'a', date: '2026-10-01', finishedAt: '2026-10-01T11:00:00Z' },
      { id: 'b', date: '2026-10-02' },
      { id: 'c', date: '2026-10-03', finishedAt: '2026-10-03T11:00:00Z' },
    ]);
    expect((await s.query('workouts', { orderBy: 'finishedAt' })).map((d) => d.id)).toEqual(['a', 'c', 'b']);
    expect((await s.query('workouts', { orderBy: 'finishedAt', desc: true })).map((d) => d.id)).toEqual(['c', 'a', 'b']);
  });

  it('булевы индексы: archived и active', async () => {
    await s.putMany('habits', [{ id: 'h1', archived: false, order: 1 }, { id: 'h2', archived: true, order: 2 }, { id: 'h3', archived: false, order: 0 }]);
    expect((await s.query('habits', { eq: { archived: false }, orderBy: 'order' })).map((d) => d.id)).toEqual(['h3', 'h1']);
    await s.put('plans', { id: 'p', active: true });
    expect(await s.query('plans', { eq: { active: true } })).toHaveLength(1);
    expect(await s.query('plans', { eq: { active: false } })).toHaveLength(0);
  });

  it('сравнение чисел и строк с кириллицей и спецсимволами не ломает JSON', async () => {
    const doc = { id: 'x', name: 'Ё-ёлка \\ " \' \n «тест» 😀', nested: { a: [1, 2, { b: null }] } };
    await s.put('products', doc);
    expect(await s.get('products', 'x')).toEqual(doc);
    expect((await s.query('products', { eq: { name: doc.name } }))[0]).toEqual(doc);
  });

  it('запрос по неиндексному полю отклоняется', async () => {
    await expect(s.query('foodEntries', { eq: { grams: 100 } })).rejects.toThrow(/не индексировано/);
  });

  it('dump и restore заменяют всё содержимое', async () => {
    await s.put('foodEntries', entry('a', '2026-10-29', 'lunch'));
    await s.put('meta', { id: 'profile', value: { name: 'Анна' } } as never);
    const dump = await s.dump();
    expect(dump.foodEntries).toHaveLength(1);
    await s.put('foodEntries', entry('b', '2026-10-29', 'lunch'));
    await s.restore(dump);
    expect((await s.query('foodEntries')).map((d) => d.id)).toEqual(['a']);
    await s.restore({});
    expect(await s.count('foodEntries')).toBe(0);
    expect(await s.count('meta')).toBe(0);
  });

  it('putMany в одной транзакции: 500 записей', async () => {
    await s.putMany('foodEntries', Array.from({ length: 500 }, (_, i) => entry(`e${i}`, '2026-10-29', 'snack')));
    expect(await s.count('foodEntries')).toBe(500);
  });

  it('параллельные чтения не теряют записи', async () => {
    const docs = Array.from({ length: 80 }, (_, i) => entry(`e${i}`, '2026-10-29', 'snack'));
    await s.putMany('foodEntries', docs);
    const rows = await Promise.all(docs.map((d) => s.get('foodEntries', d.id)));
    expect(rows.map((d) => d?.id)).toEqual(docs.map((d) => d.id));
    const [listed, n, some] = await Promise.all([
      s.query('foodEntries', { eq: { meal: 'snack' } }),
      s.count('foodEntries'),
      s.getMany('foodEntries', ['e0', 'missing', 'e79']),
    ]);
    expect(listed).toHaveLength(80);
    expect(n).toBe(80);
    expect(some.map((d) => d.id)).toEqual(['e0', 'e79']);
  });
});

describe('SqliteStore: откат при ошибке', () => {
  it('если запись в restore упала, прежние данные остаются', async () => {
    const s = await SqliteStore.open();
    await s.put('foodEntries', entry('keep', '2026-10-29', 'lunch'));
    const circular: Record<string, unknown> = { id: 'bad' };
    circular.self = circular; // JSON.stringify упадёт посередине восстановления
    await expect(s.restore({ foodEntries: [entry('new', '2026-10-30', 'lunch'), circular as never] })).rejects.toThrow();
    expect((await s.query('foodEntries')).map((d) => d.id)).toEqual(['keep']);
  });
});
