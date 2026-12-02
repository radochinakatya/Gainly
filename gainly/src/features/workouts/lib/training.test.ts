import type { Workout } from '../../../shared/db/types';
import { deloadWeight, detectRecords, e1rm, exerciseHistory, isDeloadWeek, nextWeight, planWeekIndex, restFor, tonnage, weightTrend } from './training';

const set = (exerciseId: string, weight: number, reps: number) => ({ exerciseId, weight, reps, doneAt: '2026-10-29T12:00:00Z' });
const workout = (date: string, sets: ReturnType<typeof set>[]): Workout => ({
  id: date,
  date,
  title: 'Ноги',
  startedAt: `${date}T10:00:00Z`,
  finishedAt: `${date}T11:00:00Z`,
  sets,
});

describe('тренировки: расчёты из ТЗ', () => {
  it('максимум на 1 раз: 55 × 6 ≈ 66', () => {
    expect(Math.round(e1rm(55, 6))).toBe(66);
  });
  it('тоннаж', () => {
    expect(tonnage([{ weight: 50, reps: 8 }, { weight: 55, reps: 6 }])).toBe(730);
  });

  describe('прогрессия', () => {
    it('закрыла все подходы на верхней границе — вес растёт на шаг', () => {
      const last = [50, 50, 50].map((weight) => ({ weight, reps: 8 }));
      expect(nextWeight({ last, targetSets: 3, repsMax: 8, step: 2.5 })).toEqual({ weight: 52.5, bumped: true });
    });
    it('не закрыла один подход — вес прежний', () => {
      const last = [{ weight: 50, reps: 8 }, { weight: 50, reps: 8 }, { weight: 50, reps: 7 }];
      expect(nextWeight({ last, targetSets: 3, repsMax: 8, step: 2.5 })).toEqual({ weight: 50, bumped: false });
    });
    it('гантели растут на 1 кг', () => {
      const last = [{ weight: 10, reps: 12 }, { weight: 10, reps: 12 }, { weight: 10, reps: 12 }];
      expect(nextWeight({ last, targetSets: 3, repsMax: 12, step: 1 }).weight).toBe(11);
    });
    it('без истории вес не придумывается', () => {
      expect(nextWeight({ last: [], targetSets: 3, repsMax: 8, step: 2.5 })).toEqual({ weight: 0, bumped: false });
    });
  });

  describe('разгрузка', () => {
    const plan = { createdAt: '2026-10-05T09:00:00Z', deloadWeeks: [4, 8] };
    it('недели считаются от создания плана', () => {
      expect(planWeekIndex(plan, '2026-10-05')).toBe(0);
      expect(planWeekIndex(plan, '2026-10-29')).toBe(3);
    });
    it('четвёртая неделя разгрузочная, веса × 0,8 по шагу', () => {
      expect(isDeloadWeek(plan, 3)).toBe(true);
      expect(isDeloadWeek(plan, 2)).toBe(false);
      expect(deloadWeight(52.5, 2.5)).toBe(42.5);
    });
  });

  it('отдых: своё значение важнее значений по умолчанию', () => {
    const s = { compound: 150, isolation: 90, custom: { squat: 180 } };
    expect(restFor({ id: 'squat', compound: true, restSec: 150 }, s)).toBe(180);
    expect(restFor({ id: 'rdl', compound: true, restSec: 150 }, s)).toBe(150);
    expect(restFor({ id: 'raise', compound: false, restSec: 90 }, s)).toBe(90);
    expect(restFor({ id: 'mine', compound: false, restSec: 45, custom: true }, s)).toBe(45);
  });

  describe('рекорды', () => {
    const history = [workout('2026-10-22', [set('squat', 50, 8), set('squat', 50, 8), set('rdl', 40, 10)])];
    it('рекорд веса: 55 при прошлом максимуме 50', () => {
      const r = detectRecords(history, [set('squat', 52.5, 8), set('squat', 55, 6)]);
      expect(r).toEqual([{ exerciseId: 'squat', kind: 'weight', weight: 55, reps: 6, delta: 5 }]);
    });
    it('рекорд повторов на прежнем весе', () => {
      const r = detectRecords(history, [set('rdl', 40, 11)]);
      expect(r[0]).toMatchObject({ kind: 'reps', weight: 40, reps: 11, delta: 1 });
    });
    it('первое выполнение упражнения — не рекорд', () => {
      expect(detectRecords(history, [set('bridge', 60, 10)])).toEqual([]);
    });
    it('незавершённые тренировки не считаются историей', () => {
      const draft = { ...history[0], finishedAt: undefined };
      expect(detectRecords([draft], [set('squat', 100, 1)])).toEqual([]);
    });
  });

  it('история и тренд: рост и «стоит»', () => {
    const ws = [
      workout('2026-10-01', [set('squat', 45, 8)]),
      workout('2026-10-08', [set('squat', 50, 8)]),
      workout('2026-10-15', [set('squat', 55, 8)]),
      workout('2026-10-01', [set('press', 10, 8)]),
    ];
    const h = exerciseHistory(ws, 'squat');
    expect(h.map((x) => x.weight)).toEqual([45, 50, 55]);
    expect(weightTrend(h)).toMatchObject({ delta: 10, stalled: false });
    const flat = exerciseHistory([workout('2026-10-01', [set('p', 10, 8)]), workout('2026-10-08', [set('p', 10, 8)]), workout('2026-10-15', [set('p', 10, 8)])], 'p');
    expect(weightTrend(flat).stalled).toBe(true);
  });
});
