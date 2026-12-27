import { useRef, type ComponentRef, type RefObject } from 'react';
import { ScrollView, type LayoutChangeEvent } from 'react-native';

type ScrollHandle = ComponentRef<typeof ScrollView>;

/** Прыжок к строке списка внутри Page: буква ведёт к первой записи на эту букву. */
export function useLetterJump(scrollRef: RefObject<ScrollHandle | null>) {
  const listY = useRef(0);
  const rows = useRef<number[]>([]);
  return {
    onListLayout: (e: LayoutChangeEvent) => {
      listY.current = e.nativeEvent.layout.y;
    },
    onRowLayout: (i: number, e: LayoutChangeEvent) => {
      rows.current[i] = e.nativeEvent.layout.y;
    },
    jump: (index: number) => {
      if (index < 0) return;
      const y = listY.current + (rows.current[index] ?? 0);
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
    },
  };
}
