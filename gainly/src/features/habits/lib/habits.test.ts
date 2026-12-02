import type { Habit } from '../../../shared/db/types';
import { activityStreak, habitStreak, heatmap, isDone, isScheduled, type Values } from './habits';

const daily: Pick<Habit, 'kind' | 'target' | 'schedule'> = { kind: 'check', schedule: { type: 'daily' } };
const vals = (entries: Record<string, number>): Values => new Map(Object.entries(entries));

describe('habits', () => {
  it('isDone: отметка и число с целью', () => {
    expect(isDone(daily, 1)).toBe(true);
    expect(isDone(daily, 0)).toBe(false);
    expect(isDone({ kind: 'count', target: 2000, schedule: { type: 'daily' } }, 1500)).toBe(false);
    expect(isDone({ kind: 'count', target: 2000, schedule: { type: 'daily' } }, 2000)).toBe(true);
  });

  it('isScheduled: по дням недели', () => {
    const mwf: Pick<Habit, 'schedule'> = { schedule: { type: 'weekdays', days: [0, 2, 4] } };
    expect(isScheduled(mwf, '2026-10-26')).toBe(true); // понедельник
    expect(isScheduled(mwf, '2026-10-27')).toBe(false);
  });

  it('серия: незакрытый сегодня не рвёт, пропуск вчера рвёт', () => {
    const v = vals({ '2026-10-28': 1, '2026-10-27': 1, '2026-10-26': 1 });
    expect(habitStreak(daily, v, '2026-10-29').count).toBe(3);
    expect(habitStreak(daily, vals({ '2026-10-29': 1, '2026-10-27': 1 }), '2026-10-29').count).toBe(1);
  });

  it('серия по будням пропускает выходные', () => {
    const wd: Pick<Habit, 'kind' | 'target' | 'schedule'> = { kind: 'check', schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4] } };
    const v = vals({ '2026-10-30': 1, '2026-10-29': 1, '2026-10-28': 1, '2026-10-27': 1, '2026-10-26': 1, '2026-10-23': 1 });
    expect(habitStreak(wd, v, '2026-10-31').count).toBe(6); // сб не в расписании
  });

  it('«N раз в неделю» считает недели', () => {
    const w2: Pick<Habit, 'kind' | 'target' | 'schedule'> = { kind: 'check', schedule: { type: 'perWeek', times: 2 } };
    const v = vals({ '2026-10-26': 1, '2026-10-28': 1, '2026-10-19': 1, '2026-10-21': 1 });
    expect(habitStreak(w2, v, '2026-10-29')).toEqual({ count: 2, unit: 'weeks' });
  });

  it('серия активности', () => {
    expect(activityStreak(new Set(['2026-10-29', '2026-10-28', '2026-10-26']), '2026-10-29')).toBe(2);
  });

  it('тепловая карта: 84 клетки, будущее пустое, процент', () => {
    const v = vals({ '2026-10-28': 1, '2026-10-29': 1 });
    const { cells, percent } = heatmap([{ habit: daily, values: v }], '2026-10-29');
    expect(cells).toHaveLength(84);
    expect(cells.at(-1)?.level).toBeNull();
    expect(cells.find((c) => c.date === '2026-10-29')?.level).toBe(3);
    expect(percent).toBeGreaterThan(0);
  });
});
