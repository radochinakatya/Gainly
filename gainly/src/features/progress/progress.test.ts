import { MemoryStore } from '../../shared/db/memoryStore';
import { BASE_EXERCISES } from '../../shared/db/seed/exercises';
import { BASE_PRODUCTS } from '../../shared/db/seed/products';
import { getStore, setStore } from '../../shared/db/store';
import type { Measurement, Workout } from '../../shared/db/types';
import { addDays, today, weekDays } from '../../shared/lib/dates';
import { addEntry, productItem } from '../nutrition/repo';
import { saveProfile } from '../profile/repo';
import { buildAchievements, buildBody, countRecords, inCalorieNorm, loadAchievements, loadWeek } from './data';
import { lastValues, latestOf, saveMeasurement } from './repo';

const m = (date: string, extra: Partial<Measurement>): Measurement => ({ id: date, date, ...extra });
const set = (weight: number, reps: number) => ({ exerciseId: 'ex-squat', weight, reps, doneAt: '2026-10-29T12:00:00Z' });
const w = (date: string, sets: ReturnType<typeof set>[]): Workout => ({ id: date, date, title: 'Ноги', startedAt: `${date}T10:00:00Z`, finishedAt: `${date}T11:00:00Z`, sets });

beforeEach(async () => {
  setStore(new MemoryStore());
  await (await getStore()).putMany('exercises', BASE_EXERCISES);
  await (await getStore()).putMany('products', BASE_PRODUCTS);
});

describe('замеры', () => {
  it('прошлые значения подставляются из последних известных', () => {
    const list = [m('2026-10-12', { weightKg: 62, waistCm: 70 }), m('2026-10-26', { weightKg: 61.4 })];
    expect(lastValues(list)).toEqual({ weightKg: 61.4, waistCm: 70 });
    expect(lastValues(list, '2026-10-26')).toEqual({ weightKg: 62, waistCm: 70 });
    expect(latestOf(list, 'waistCm')).toEqual({ value: 70, date: '2026-10-12' });
  });
  it('повторный замер за день дополняет, а не затирает', async () => {
    await saveMeasurement('2026-10-29', { weightKg: 61 });
    await saveMeasurement('2026-10-29', { waistCm: 68 });
    expect((await (await getStore()).get<Measurement>('measurements', '2026-10-29'))).toMatchObject({ weightKg: 61, waistCm: 68 });
  });
  it('тело: вес за месяц и изменение обхватов', () => {
    const list = [
      m('2026-10-01', { weightKg: 62, waistCm: 69.5, hipsCm: 97 }),
      m('2026-10-15', { weightKg: 61.8 }),
      m('2026-10-29', { weightKg: 61.4, waistCm: 68, hipsCm: 96 }),
    ];
    const b = buildBody(list, '2026-10-29');
    expect(b.latest).toEqual({ date: '2026-10-29', value: 61.4 });
    expect(b.monthDelta).toBe(-0.6);
    expect(b.circ.find((c) => c.key === 'waistCm')).toMatchObject({ value: 68, delta: -1.5 });
    expect(b.circ.find((c) => c.key === 'hipsCm')?.delta).toBe(-1);
  });
});

describe('достижения', () => {
  it('рекорды считаются по всей истории', () => {
    expect(countRecords([w('2026-10-01', [set(45, 8)]), w('2026-10-08', [set(50, 8)]), w('2026-10-15', [set(50, 9)]), w('2026-10-22', [set(50, 9)])])).toBe(2);
  });
  it('карточки и полученные бейджи', () => {
    const r = buildAchievements({ activeDays30: 12, workouts: 24, records: 7, measurements: 12, proteinStreak: 7 });
    expect(r.cards.map((c) => c.value)).toEqual([12, 24, 7, 12]);
    expect(r.earned).toEqual(expect.arrayContaining(['Архитектор тела', 'Неделя белка', 'Первая тренировка']));
    expect(r.earned).not.toContain('Директор зала');
  });
  it('загрузка из БД', async () => {
    await saveMeasurement(today(), { weightKg: 60 });
    const a = await loadAchievements();
    expect(a.cards[3].value).toBe(1);
    expect(a.earned).toContain('Первый замер');
  });
});

describe('неделя', () => {
  it('«в норме» — от 90 до 110%', () => {
    expect([1700, 1850, 2000, 2100].map((k) => inCalorieNorm(k, 1850))).toEqual([true, true, true, false]);
  });

  it('калории по дням, тренировки и шаги', async () => {
    await saveProfile({ name: 'А', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: new Date().toISOString() });
    await saveMeasurement(today(), { weightKg: 61.4 });
    const days = weekDays(today());
    const idx = days.indexOf(today());
    const past = days.filter((_, i) => i < idx);
    const chicken = productItem(BASE_PRODUCTS.find((p) => p.name === 'Куриная грудка запечённая')!);
    for (const d of past) await addEntry(chicken, 1100, d, 'lunch'); // 1815 ккал, 363 г белка
    const s = await loadWeek();
    expect(s.norm.kcal).toBe(1750);
    expect(s.days).toHaveLength(7);
    expect(s.days.filter((x) => x.has)).toHaveLength(past.length);
    expect(s.inNorm).toBe(past.length);
    expect(s.proteinDays).toBe(past.length);
    expect(s.stepsAvg).toBe(0);
  });

  it('прошлая неделя не попадает в текущую', async () => {
    const chicken = productItem(BASE_PRODUCTS[0]);
    await addEntry(chicken, 100, addDays(weekDays(today())[0], -1), 'lunch');
    expect((await loadWeek()).days.some((d) => d.has)).toBe(false);
  });
});
