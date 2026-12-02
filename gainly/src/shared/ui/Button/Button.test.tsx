import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from './Button';

describe('Button', () => {
  it('вызывает onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Сохранить" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('не нажимается в состоянии loading', async () => {
    const onPress = jest.fn();
    await render(<Button label="Сохранить" loading onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText('Сохраняю')).toBeTruthy();
  });
});
