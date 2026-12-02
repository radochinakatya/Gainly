import { arcFill, SEGMENT } from './MacroRing';

describe('кольцо КБЖУ', () => {
  it('дуга заполняется по своей норме: 92 из 120 г белка', () => {
    expect(arcFill(92, 120)).toBeCloseTo(0.767, 2);
    expect(SEGMENT * arcFill(92, 120)).toBeCloseTo(50.3, 0); // в дизайне 50,3 из 65,6
  });
  it('перебор не вылезает за свой сегмент', () => {
    expect(arcFill(150, 120)).toBe(1);
  });
  it('пустой день и нулевая норма не дают NaN', () => {
    expect(arcFill(0, 120)).toBe(0);
    expect(arcFill(10, 0)).toBe(0);
  });
});
