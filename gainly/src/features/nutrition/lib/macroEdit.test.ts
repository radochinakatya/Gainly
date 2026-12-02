import { editMacro, kcalOf, per100From, sameMacros } from './macroEdit';

const curd = { kcal: 242, protein: 34, fat: 10, carbs: 6, fiber: 0 }; // творог 5%, 200 г

describe('ручная правка КБЖУ', () => {
  it('белки меньше на 10 г — калорий меньше на 40', () => {
    const n = editMacro(curd, 'protein', 24);
    expect(n.protein).toBe(24);
    expect(curd.kcal - n.kcal).toBe(40);
    expect(n.kcal).toBe(202);
  });
  it('жиры и углеводы тоже пересчитывают калории (9 и 4 ккал на грамм)', () => {
    expect(editMacro(curd, 'fat', 0).kcal).toBe(242 - 90);
    expect(editMacro(curd, 'carbs', 16).kcal).toBe(242 + 40);
  });
  it('калории можно задать вручную, БЖУ остаются', () => {
    const n = editMacro(curd, 'kcal', 300);
    expect(n).toMatchObject({ kcal: 300, protein: 34, fat: 10, carbs: 6 });
  });
  it('отрицательное значение становится нулём, клетчатка не меняется', () => {
    expect(editMacro(curd, 'protein', -5).protein).toBe(0);
    expect(editMacro({ ...curd, fiber: 3 }, 'fat', 5).fiber).toBe(3);
  });
  it('калории упаковки, не сходящиеся с БЖУ, при правке не «исправляются» разом, а сдвигаются на разницу', () => {
    const label = { kcal: 242, protein: 34, fat: 10, carbs: 6, fiber: 0 }; // по формуле было бы 250
    expect(kcalOf(label)).toBe(250);
    expect(editMacro(label, 'protein', 34).kcal).toBe(242); // ничего не менял — ничего не поменялось
  });
  it('значения порции пересчитываются на 100 г и обратно', () => {
    const per100 = per100From(editMacro(curd, 'protein', 24), 200);
    expect(per100.protein).toBe(12);
    expect(per100.kcal).toBe(101);
    expect(per100.kcal * 2).toBeCloseTo(editMacro(curd, 'protein', 24).kcal);
  });
  it('sameMacros отличает правку от оригинала', () => {
    expect(sameMacros(curd, { ...curd })).toBe(true);
    expect(sameMacros(curd, editMacro(curd, 'protein', 30))).toBe(false);
  });
});
