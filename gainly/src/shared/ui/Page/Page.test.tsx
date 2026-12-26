import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '../Button';
import { Text } from '../Text';
import { Page } from './Page';

describe('Page', () => {
  it('нижняя кнопка остаётся на экране и её можно нажать', async () => {
    const onPress = jest.fn();
    await render(
      <Page bottom={<Button label="Дальше" onPress={onPress} />}>
        <Text>Давай знакомиться</Text>
      </Page>,
    );
    expect(screen.getByText('Дальше')).toBeTruthy();
    await fireEvent.press(screen.getByText('Дальше'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
