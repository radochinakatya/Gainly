import { fireEvent, render, screen } from '@testing-library/react-native';
import { BottomNav } from './BottomNav';

const routes = ['index', 'food', 'workouts', 'progress'].map((name) => ({ key: `${name}-1`, name }));

async function setup(index = 0) {
  const props = { navigateToTab: jest.fn(), onAdd: jest.fn(), insets: { top: 0, bottom: 0, left: 0, right: 0 }, state: { index, routes } };
  await render(<BottomNav {...(props as never as React.ComponentProps<typeof BottomNav>)} />);
  return props;
}

describe('BottomNav', () => {
  it('подписи как в дизайне: Сегодня, Питание, Зал, Прогресс', async () => {
    await setup();
    for (const label of ['Сегодня', 'Питание', 'Зал', 'Прогресс']) expect(screen.getByLabelText(label)).toBeTruthy();
  });
  it('переключает вкладку, но не активную', async () => {
    const props = await setup(0);
    await fireEvent.press(screen.getByLabelText('Сегодня'));
    expect(props.navigateToTab).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Питание'));
    expect(props.navigateToTab).toHaveBeenCalledWith('food-1');
  });
  it('кнопка «+» сообщает, на какой вкладке нажата', async () => {
    const props = await setup(3);
    await fireEvent.press(screen.getByLabelText('Добавить'));
    expect(props.onAdd).toHaveBeenCalledWith('progress');
  });
});
