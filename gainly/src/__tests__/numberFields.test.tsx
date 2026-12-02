import { BigNumber } from '../shared/ui/BigNumber/BigNumber';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { ItemsEditor } from '../features/nutrition/components/ItemsEditor';
import { NumberInline } from '../shared/ui/fields/NumberInline';

function Grams({ onValue }: { onValue: (n: number) => void }) {
  const [v, setV] = useState(100);
  return <NumberInline label="Граммы" unit="г" min={5} value={v} onValue={(n) => { setV(n); onValue(n); }} />;
}

describe('поля с числом: можно вписать с клавиатуры', () => {
  it('вписанное число доходит до данных, меньше минимума подтягивается при выходе', async () => {
    const seen: number[] = [];
    await render(<Grams onValue={(n) => seen.push(n)} />);
    const input = screen.getByLabelText('Граммы');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '250');
    expect(seen.at(-1)).toBe(250);
    await fireEvent.changeText(input, '2');
    expect(seen.at(-1)).toBe(250); // 2 < минимума: пока не принимаем, печатать можно дальше
    await fireEvent(input, 'blur');
    expect(seen.at(-1)).toBe(5);
    expect(screen.getByLabelText('Граммы').props.value).toBe('5');
  });

  it('состав рецепта: граммы ингредиента вписываются без «+» и «−»', async () => {
    const onChange = jest.fn();
    await render(
      <ItemsEditor
        title="Состав"
        total="0 ккал"
        items={[{ key: 'a', name: 'Овсянка', unit: 'g', grams: 100, per100: { kcal: 370, protein: 12, fat: 6, carbs: 60, fiber: 8 } }]}
        onChange={onChange}
        onRemove={() => {}}
        addLabel="Добавить"
        onAdd={() => {}}
        onSearch={() => {}}
      />,
    );
    const input = screen.getByLabelText('Овсянка, г');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '175,5');
    expect(onChange).toHaveBeenLastCalledWith([175.5]);
  });
});

describe('крупное число с единицей', () => {
  it('число и «ккал» отдельными элементами на одной линии, читается целиком', async () => {
    await render(<BigNumber value="1 840" unit="ккал" />);
    expect(screen.getByLabelText('1 840 ккал')).toBeTruthy();
    expect(screen.getByText('ккал').props.numberOfLines).toBe(1);
  });
});
