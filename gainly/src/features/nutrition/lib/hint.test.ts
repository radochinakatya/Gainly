import type { FoodItem } from '../types';
import { proteinHint } from './hint';

const item = (name: string, kcal: number, protein: number, fat = 0, carbs = 0): FoodItem => ({
  kind: 'product',
  refId: name,
  name,
  unit: 'g',
  per100: { kcal, protein, fat, carbs, fiber: 0 },
  defaultGrams: 100,
});

describe('proteinHint', () => {
  const curd = item('Творог 5%', 121, 17, 5, 3);
  const oil = item('Масло', 899, 0, 99.9, 0);

  it('предлагает продукт и порцию, которую удобно отмерить', () => {
    const h = proteinHint(28, 614, [oil, curd]);
    expect(h?.text).toBe('Добери 28 г белка: творог 5% (175 г)');
  });
  it('не предлагает, если белок закрыт или калорий не осталось', () => {
    expect(proteinHint(0, 500, [curd])).toBeUndefined();
    expect(proteinHint(30, 0, [curd])).toBeUndefined();
  });
  it('пропускает то, что не влезает в остаток калорий', () => {
    expect(proteinHint(28, 100, [curd])).toBeUndefined();
  });
  it('сокращения вроде «ПП» не превращаются в строчные', () => {
    expect(proteinHint(10, 500, [item('ПП-хлебцы', 250, 20, 2, 30)])?.text).toContain('ПП-хлебцы');
  });
  it('не предлагает невозможные порции: яичный белок на 400 г', () => {
    const white = item('Яичный белок', 52, 11);
    expect(proteinHint(44, 800, [white])).toBeUndefined();
    const cheese = item('Сыр твёрдый', 360, 25, 28, 0);
    const h = proteinHint(40, 900, [cheese, curd]);
    expect(h?.item.name).toBe('Творог 5%');
    expect(h!.grams).toBeLessThanOrEqual(250);
  });
  it('если одним продуктом не закрыть, честно пишет, сколько даст', () => {
    const h = proteinHint(80, 1500, [curd]);
    expect(h?.grams).toBe(250);
    expect(h?.text).toMatch(/это ещё ≈ 43 г белка/);
    expect(h?.text).toContain('(250 г)');
  });
  it('батончики и порошки не больше 40 г, яйца не больше трёх', () => {
    const bar = item('Протеиновый батончик', 380, 50, 10, 20);
    expect(proteinHint(20, 600, [bar])?.grams).toBeLessThanOrEqual(40);
    const egg = item('Яйцо куриное', 157, 12.7, 11.5, 0.7);
    expect(proteinHint(30, 600, [egg])?.grams).toBeLessThanOrEqual(165);
  });
});
