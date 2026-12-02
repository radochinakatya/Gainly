import { MemoryStore } from '../../shared/db/memoryStore';
import { setStore } from '../../shared/db/store';
import type { Profile } from '../../shared/db/types';
import { today } from '../../shared/lib/dates';
import { saveMeasurement } from '../progress/repo';
import { acceptNormShift, dismissNormShift, getProfile, normFor, normShift, refreshNorm, saveProfile, saveProfileRecalc } from './repo';

const base: Profile = { name: 'Анна', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: '2026-10-01T00:00:00Z' };

beforeEach(() => setStore(new MemoryStore()));

describe('вопрос «пересчитать норму?»', () => {
  const p = refreshNorm(base, 61.4, new Date(2026, 9, 29));

  it('норма запоминается вместе с весом и не меняется сама', () => {
    expect(p.norm).toEqual({ kcal: 1750, protein: 125, fat: 60, carbs: 180 });
    expect(p.normWeightKg).toBe(61.4);
    expect(normFor(p, 55)).toEqual(p.norm); // вес стал другим, а норма прежняя
  });

  it('до 2 кг разницы вопроса нет, после — есть и показывает новую норму', () => {
    expect(normShift(p, 60.2)).toBeNull();
    const s = normShift(p, 58.9, new Date(2026, 9, 29));
    expect(s).toMatchObject({ fromKg: 61.4, toKg: 58.9 });
    expect(s!.next.kcal).toBeLessThan(s!.current.kcal);
  });

  it('набор веса тоже предлагает пересчёт вверх', () => {
    expect(normShift(p, 64, new Date(2026, 9, 29))!.next.kcal).toBeGreaterThan(1750);
  });

  it('ручную норму не трогаем', () => {
    expect(normShift({ ...p, normOverride: { kcal: 1700, protein: 100, fat: 60, carbs: 180 } }, 50)).toBeNull();
  });

  it('повреждённая норма в профиле не показывается: считаем заново', () => {
    const broken = { ...p, norm: { kcal: -13900, protein: 0, fat: 0, carbs: 0 }, normOverride: { kcal: NaN, protein: 1, fat: 1, carbs: 1 } };
    expect(normFor(broken, 61.4, new Date(2026, 9, 29)).kcal).toBe(1750);
  });

  it('старый профиль без сохранённой нормы считается на лету и не спрашивает', () => {
    expect(normShift(base, 50)).toBeNull();
    expect(normFor(base, 61.4, new Date(2026, 9, 29)).kcal).toBe(1750);
  });

  it('«Не сейчас» молчит, пока вес не сдвинется ещё на килограмм', async () => {
    await saveProfile(p);
    await dismissNormShift(p, 58.9);
    const d = (await getProfile())!;
    expect(normShift(d, 58.5)).toBeNull();
    expect(normShift(d, 57.8)).not.toBeNull();
  });

  it('«Пересчитать» обновляет норму и вес-основание', async () => {
    await saveProfile(p);
    await acceptNormShift(p, 58.9);
    const d = (await getProfile())!;
    expect(d.normWeightKg).toBe(58.9);
    expect(d.norm!.kcal).toBeLessThan(1750);
    expect(normShift(d, 58.9)).toBeNull();
  });

  it('смена цели пересчитывает сразу, по последнему весу из замеров', async () => {
    await saveMeasurement(today(), { weightKg: 61.4 });
    await saveProfileRecalc({ ...p, goal: 'bulk' });
    expect((await getProfile())!.norm!.kcal).toBe(2260);
  });
});
