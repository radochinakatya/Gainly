import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { DragList, moveItem } from './DragList';

describe('перестановка упражнений', () => {
  it('moveItem переносит элемент, остальные сдвигаются', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });
  it('список показывает строки и ручку для перетаскивания у каждой', async () => {
    await render(<DragList items={['Присед', 'Жим', 'Тяга']} keyOf={(x) => x} rowHeight={64} onReorder={() => {}} renderRow={(x) => <Text>{x}</Text>} />);
    expect(screen.getByText('Жим')).toBeTruthy();
    expect(screen.getAllByLabelText('Перетащить, чтобы изменить порядок')).toHaveLength(3);
  });
});
