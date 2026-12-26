import { addDays, dayKey, diffDays, formatDay, mmss, relativeDay, weekDays, weekdayIndex, weekStart } from './dates';
import { formatNum, formatNumber, formatSigned, plural } from './format';
import { checkKcal, recipePer100, scale, sum, ZERO } from './macros';
import { compareRu } from './compareRu';
import { parseNumber, round } from './parseNumber';

describe('format', () => {
  it('formatNumber: пробел тысяч и запятая', () => {
    expect(formatNumber(1850)).toMatch(/^1\s850$/);
    expect(formatNumber(1.5, 1)).toBe('1,5');
  });
  it('formatNum убирает «,0»', () => {
    expect(formatNum(17)).toBe('17');
    expect(formatNum(22.54)).toBe('22,5');
  });
  it('formatSigned: знаки', () => {
    expect(formatSigned(-0.3)).toBe('−0,3');
    expect(formatSigned(2.5)).toBe('+2,5');
    expect(formatSigned(0)).toBe('0');
  });
  it('plural', () => {
    const f: [string, string, string] = ['продукт', 'продукта', 'продуктов'];
    expect([1, 2, 5, 11, 21, 24].map((n) => plural(n, f))).toEqual(['продукт', 'продукта', 'продуктов', 'продуктов', 'продукт', 'продукта']);
  });
});

describe('dates', () => {
  it('dayKey и formatDay', () => {
    const d = new Date(2026, 9, 29);
    expect(dayKey(d)).toBe('2026-10-29');
    expect(formatDay(d)).toBe('Четверг, 29 октября');
  });
  it('неделя начинается с понедельника', () => {
    expect(weekdayIndex('2026-10-29')).toBe(3); // четверг
    expect(weekStart('2026-10-29')).toBe('2026-10-26');
    expect(weekDays('2026-10-29')[6]).toBe('2026-11-01');
  });
  it('addDays переходит через месяц и diffDays считает дни', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(diffDays('2026-10-26', '2026-10-29')).toBe(3);
  });
  it('relativeDay и mmss', () => {
    expect(relativeDay('2026-10-28', '2026-10-29')).toBe('Вчера, 28 октября');
    expect(mmss(150)).toBe('2:30');
  });
});

describe('parseNumber', () => {
  it('понимает запятую и точку, отбрасывает мусор', () => {
    expect(parseNumber('61,4')).toBe(61.4);
    expect(parseNumber(' 61.4 ')).toBe(61.4);
    expect(parseNumber('61.4.')).toBe(61.4);
    expect(parseNumber('61.')).toBe(61);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('.')).toBeNull();
  });
  it('round без хвостов', () => {
    expect(round(0.1 + 0.2, 1)).toBe(0.3);
  });
});

describe('macros', () => {
  const curd = { kcal: 121, protein: 17, fat: 5, carbs: 3, fiber: 0 };
  it('scale: творог 200 г', () => {
    const n = scale(curd, 200);
    expect([n.kcal, n.protein, n.fat, n.carbs]).toEqual([242, 34, 10, 6]);
  });
  it('sum складывает', () => {
    expect(sum([curd, curd]).kcal).toBe(242);
    expect(sum([]).kcal).toBe(ZERO.kcal);
  });
  it('checkKcal: допуск max(15, 8%)', () => {
    expect(checkKcal(310, 11, 2, 62).ok).toBe(true); // 44+18+248 = 310
    expect(checkKcal(310, 11, 2, 40).ok).toBe(false);
    expect(checkKcal(0, 0, 0, 0).ok).toBe(false);
  });
  it('рецепт: КБЖУ на 100 г считается от веса готового блюда', () => {
    const items = [{ per100: { kcal: 100, protein: 10, fat: 1, carbs: 5, fiber: 0 }, grams: 400 }];
    expect(recipePer100(items, 400).kcal).toBe(100);
    expect(recipePer100(items, 200).kcal).toBe(200); // вода ушла: плотнее
  });
});

describe('compareRu', () => {
  it('сортирует русские названия без localeCompare', () => {
    expect(['Яблоко', 'Абрикос', 'Банан'].sort(compareRu)).toEqual(['Абрикос', 'Банан', 'Яблоко']);
  });
});
