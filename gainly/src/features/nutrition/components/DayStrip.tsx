import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { addDays, parseDay, today, WEEKDAY_SHORT, weekDays } from '../../../shared/lib/dates';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Text } from '../../../shared/ui/Text';

type Props = { selected: string; onSelect: (d: string) => void; marked: Set<string> };

/** Неделя полоской: выбранный день тёмный, дни с записями — с зелёной точкой. Свайп листает недели. */
export function DayStrip({ selected, onSelect, marked }: Props) {
  const days = weekDays(selected);
  const now = today();
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 40) onSelect(addDays(selected, e.translationX < 0 ? 7 : -7));
    });
  return (
    <GestureDetector gesture={swipe}>
      <View style={styles.row} accessibilityRole="tablist" accessibilityLabel="Дни недели">
        {days.map((d, i) => {
          const on = d === selected;
          const dot = marked.has(d);
          const date = parseDay(d);
          return (
            <Pressable
              key={d}
              onPress={() => onSelect(d)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${WEEKDAY_SHORT[i]} ${date.getDate()}${d === now ? ', сегодня' : ''}${dot ? ', есть записи' : ''}`}
              style={[styles.day, on ? { backgroundColor: colors.ink } : { backgroundColor: d > now ? 'transparent' : colors.surface }]}
            >
              <Text variant="caption" style={{ color: on ? colors.navInk : colors.muted }}>
                {WEEKDAY_SHORT[i]}
              </Text>
              <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold', color: on ? colors.surface : d > now ? colors.muted : colors.ink }}>
                {date.getDate()}
              </Text>
              <View style={[styles.dot, dot && { backgroundColor: on ? colors.food : '#5FAE3B' }]} />
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xxs },
  day: { borderRadius: radius.md, flex: 1, alignItems: 'center', gap: 2, minHeight: 64, paddingVertical: space.xs },
  dot: { borderRadius: radius.full, width: 6, height: 6 },
});
