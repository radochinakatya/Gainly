import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { DotsSixVerticalIcon } from 'phosphor-react-native';
import { colors } from '../../theme/tokens';

/** Переносит элемент с позиции from на позицию to, остальные сдвигаются. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

type Props<T> = {
  items: readonly T[];
  keyOf: (item: T, index: number) => string;
  /** Высота строки одинаковая у всех: по ней считается, куда попал палец. */
  rowHeight: number;
  renderRow: (item: T, index: number) => ReactNode;
  onReorder: (from: number, to: number) => void;
};

/**
 * Список, строки которого переставляются перетаскиванием за «ручку» слева.
 * Пока тянешь, остальные строки расступаются, после отпускания порядок сохраняется.
 */
export function DragList<T>({ items, keyOf, rowHeight, renderRow, onReorder }: Props<T>) {
  const active = useSharedValue(-1);
  const drag = useSharedValue(0);
  const n = items.length;
  return (
    <View style={{ height: n * rowHeight }}>
      {items.map((it, i) => (
        <DragRow key={keyOf(it, i)} index={i} count={n} height={rowHeight} active={active} drag={drag} onReorder={onReorder}>
          {renderRow(it, i)}
        </DragRow>
      ))}
    </View>
  );
}

function DragRow({ index, count, height, active, drag, onReorder, children }: { index: number; count: number; height: number; active: SharedValue<number>; drag: SharedValue<number>; onReorder: (from: number, to: number) => void; children: ReactNode }) {
  const pan = Gesture.Pan()
    .activateAfterLongPress(180)
    .onStart(() => {
      active.set(index);
      drag.set(0);
      runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
    })
    .onUpdate((e) => {
      drag.set(Math.min((count - 1 - index) * height, Math.max(-index * height, e.translationY)));
    })
    .onEnd(() => {
      const to = Math.min(count - 1, Math.max(0, Math.round((index * height + drag.get()) / height)));
      active.set(-1);
      drag.set(0);
      if (to !== index) runOnJS(onReorder)(index, to);
    })
    .onFinalize(() => {
      active.set(-1);
      drag.set(0);
    });

  const style = useAnimatedStyle(() => {
    const a = active.get();
    if (a === index) return { shadowOpacity: 0.18, elevation: 6, zIndex: 10, transform: [{ translateY: drag.get() }] };
    let shift = 0;
    if (a >= 0) {
      const to = Math.min(count - 1, Math.max(0, Math.round((a * height + drag.get()) / height)));
      if (a < index && index <= to) shift = -height;
      else if (to <= index && index < a) shift = height;
    }
    return { shadowOpacity: 0, elevation: 0, zIndex: 0, transform: [{ translateY: withTiming(shift, { duration: 120 }) }] };
  });

  return (
    <Animated.View style={[{ backgroundColor: colors.surface, shadowColor: '#000', shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, height }, style]}>
      <View style={styles.row}>
        <GestureDetector gesture={pan}>
          <View style={styles.handle} accessible accessibilityLabel="Перетащить, чтобы изменить порядок" accessibilityRole="adjustable" hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}>
            <DotsSixVerticalIcon size={20} color={colors.muted} weight="bold" />
          </View>
        </GestureDetector>
        <View style={styles.content}>{children}</View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, borderTopColor: colors.line, flex: 1, flexDirection: 'row', alignItems: 'center' },
  handle: { alignItems: 'center', justifyContent: 'center', width: 32, height: '100%' },
  content: { flex: 1 },
});
