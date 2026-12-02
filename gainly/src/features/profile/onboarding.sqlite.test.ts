import { SqliteStore } from '../../shared/db/client';
import { ensureSeed } from '../../shared/db/seed';
import { setStore } from '../../shared/db/store';
import { loadDiary } from '../nutrition/diary';
import { loadToday } from '../today/data';
import { finishOnboarding, type Draft } from './onboarding';
import { getProfile, latestWeight, normFor } from './repo';

// Настоящий SQLite из Node вместо нативного expo-sqlite.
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

const draft: Draft = {
  name: 'Анна',
  sex: 'f',
  birthYear: 1999,
  heightCm: 168,
  weightKg: 61.4,
  lifestyle: { steps: '8-10', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' },
  goal: 'cut',
  deficit: 15,
  consent: true,
};

describe('онбординг на настоящем SQLite', () => {
  beforeEach(async () => {
    setStore(await SqliteStore.open());
    await ensureSeed();
  });

  it('рост, вес, возраст и норма сохраняются и читаются обратно', async () => {
    await finishOnboarding(draft);
    const p = await getProfile();
    expect(p).toMatchObject({ name: 'Анна', heightCm: 168, birthYear: 1999, goal: 'cut', deficit: 15 });
    expect(await latestWeight()).toBe(61.4);
    const n = normFor(p!, 61.4);
    expect(n.kcal).toBeGreaterThan(1200);
    expect(n.kcal).toBeLessThan(3500);
  });

  it('главный экран и дневник получают реальную норму и положительный остаток', async () => {
    await finishOnboarding(draft);
    const today = await loadToday();
    expect(today.profile?.name).toBe('Анна');
    expect(today.weight).toBe(61.4);
    expect(today.norm.kcal).toBeGreaterThan(1200);
    expect(today.eaten.kcal).toBe(0);
    const diary = await loadDiary();
    expect(diary.norm.kcal - diary.eaten.kcal).toBeGreaterThan(0);
  });

  it('повторное прохождение онбординга перезаписывает данные', async () => {
    await finishOnboarding(draft);
    await finishOnboarding({ ...draft, name: 'Мария', heightCm: 175, weightKg: 70 });
    expect(await getProfile()).toMatchObject({ name: 'Мария', heightCm: 175 });
    expect(await latestWeight()).toBe(70);
  });
});
