import { allowedDeficits, bmiOf, calcNorm, calcNormDetails, effectiveDeficit, fiberNorm, goalHint, type Lifestyle } from './calcNorm';

const mixed: Lifestyle = { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' };
const anna = { sex: 'f', age: 27, heightCm: 168, weightKg: 61.4, lifestyle: mixed } as const;

describe('норма калорий и БЖУ: пример (женщина, 27 лет, 168 см, 61,4 кг)', () => {
  it('разбор энергии: базовый обмен, шаги, тренировки, день, переваривание', () => {
    const d = calcNormDetails({ ...anna, goal: 'maintain' });
    expect(d).toMatchObject({ bmr: 1368, stepsKcal: 245, workoutKcal: 161, dailyKcal: 96, tdee: 2057 });
  });
  it('снижение веса (дефицит 15%): 1 750 / 125 / 60 / 180', () => {
    expect(calcNorm({ ...anna, goal: 'cut' })).toEqual({ kcal: 1750, protein: 125, fat: 60, carbs: 180 });
  });
  it('поддержание: 2 060 / 110 / 60 / 270', () => {
    expect(calcNorm({ ...anna, goal: 'maintain' })).toEqual({ kcal: 2060, protein: 110, fat: 60, carbs: 270 });
  });
  it('рекомпозиция (−5%): 1 950 / 110 / 60 / 245', () => {
    expect(calcNorm({ ...anna, goal: 'recomp' })).toEqual({ kcal: 1950, protein: 110, fat: 60, carbs: 245 });
  });
  it('набор (+10%): 2 260 / 110 / 60 / 320', () => {
    expect(calcNorm({ ...anna, goal: 'bulk' })).toEqual({ kcal: 2260, protein: 110, fat: 60, carbs: 320 });
  });
  it('клетчатка: 14 г на 1 000 ккал', () => {
    expect([1750, 2060, 1950, 2260].map(fiberNorm)).toEqual([25, 29, 27, 32]);
  });
});

describe('активность влияет на калории', () => {
  const kcal = (lifestyle: Lifestyle) => calcNormDetails({ ...anna, goal: 'maintain', lifestyle }).tdee;
  it('больше шагов, тренировок и движения в течение дня — больше калорий', () => {
    const base = kcal({ steps: 'lt4', workouts: '0', workoutLen: 'lt60', daily: 'sit' });
    expect(kcal({ ...mixed, steps: '10-12', workouts: '0', daily: 'sit' })).toBeGreaterThan(base);
    expect(kcal({ steps: 'lt4', workouts: '5+', workoutLen: '90-120', daily: 'sit' })).toBeGreaterThan(base);
    expect(kcal({ steps: 'lt4', workouts: '0', workoutLen: 'lt60', daily: 'stand' })).toBeGreaterThan(base);
  });
  it('если тренировок нет, их длительность ни на что не влияет', () => {
    expect(kcal({ steps: '6-8', workouts: '0', workoutLen: 'lt60', daily: 'mixed' })).toBe(kcal({ steps: '6-8', workouts: '0', workoutLen: '90-120', daily: 'mixed' }));
  });
  it('«25 тыс. и больше» считается как 27 500 шагов', () => {
    expect(calcNormDetails({ ...anna, goal: 'maintain', lifestyle: { ...mixed, steps: '25+' } }).stepsKcal).toBe(Math.round(27500 * 0.00057 * 61.4));
  });
  it('общий расход не уходит выше 2,4 базового обмена', () => {
    const d = calcNormDetails({ ...anna, goal: 'maintain', lifestyle: { steps: '25+', workouts: '5+', workoutLen: '90-120', daily: 'stand' } });
    expect(d.tdee).toBeLessThanOrEqual(Math.round(d.bmr * 2.4));
  });
});

describe('цели, ИМТ и ограничения', () => {
  it('дефицит выбирается из 10/15/20, по умолчанию 15', () => {
    const k = (deficit?: number) => calcNormDetails({ ...anna, goal: 'cut', deficit }).adjust;
    expect([k(10), k(15), k(20), k()]).toEqual([-0.1, -0.15, -0.2, -0.15]);
  });
  it('ИМТ ниже 20: дефицит не больше 10%, ниже 17,5: дефицита нет', () => {
    expect(allowedDeficits(22)).toEqual([10, 15, 20]);
    expect(allowedDeficits(19)).toEqual([10]);
    expect(allowedDeficits(17)).toEqual([]);
    expect(effectiveDeficit(19, 20)).toBe(10);
    const thin = calcNormDetails({ sex: 'f', age: 25, heightCm: 170, weightKg: 48, goal: 'cut' });
    expect(bmiOf(48, 170)).toBeLessThan(17.5);
    expect(thin.adjust).toBe(0); // калории на поддержание
    expect(goalHint('cut', 15, 16.6)).toMatch(/дефицит не нужен/);
  });
  it('при ИМТ выше 25 белок и жиры считаются от условного веса', () => {
    const d = calcNormDetails({ sex: 'm', age: 30, heightCm: 180, weightKg: 100, goal: 'cut', lifestyle: { steps: '4-6', workouts: '0', workoutLen: 'lt60', daily: 'sit' } });
    expect(d.conditional).toBe(true);
    expect(d.macroWeightKg).toBeCloseTo(81, 0); // 25 × 1,8²
    expect(d.norm).toMatchObject({ protein: 160, fat: 80 });
  });
  it('на сушке белок 2 г/кг, в остальных случаях 1,8', () => {
    expect(calcNorm({ ...anna, goal: 'cut' }).protein).toBe(125); // 122,8 → 125
    expect(calcNorm({ ...anna, goal: 'bulk' }).protein).toBe(110); // 110,5 → 110
  });
  it('БЖУ кратны 5 г, углеводы не уходят в минус, калории не опускаются ниже минимума', () => {
    for (const goal of ['cut', 'maintain', 'recomp', 'bulk'] as const) {
      const n = calcNorm({ ...anna, goal });
      for (const v of [n.protein, n.fat, n.carbs]) expect(v % 5).toBe(0);
      expect(n.carbs).toBeGreaterThanOrEqual(0);
    }
    const tiny = calcNorm({ sex: 'f', age: 80, heightCm: 130, weightKg: 30, goal: 'cut', lifestyle: { steps: 'lt4', workouts: '0', workoutLen: 'lt60', daily: 'sit' } });
    expect(tiny.kcal).toBeGreaterThanOrEqual(1200);
    expect(calcNorm({ ...anna, sex: 'm', age: 80, heightCm: 130, weightKg: 30, goal: 'cut', lifestyle: { steps: 'lt4', workouts: '0', workoutLen: 'lt60', daily: 'sit' } }).kcal).toBeGreaterThanOrEqual(1500);
  });
  it('мужчины получают больше, чем женщины, при тех же данных', () => {
    expect(calcNorm({ ...anna, sex: 'm', goal: 'maintain' }).kcal).toBeGreaterThan(calcNorm({ ...anna, goal: 'maintain' }).kcal);
  });
  it('норма никогда не бывает отрицательной или NaN, даже при мусорных данных', () => {
    for (const age of [0, 27, 120, 2025]) {
      const n = calcNorm({ ...anna, age, goal: 'cut' });
      expect(Number.isFinite(n.kcal) && n.kcal >= 1200).toBe(true);
    }
  });
});
