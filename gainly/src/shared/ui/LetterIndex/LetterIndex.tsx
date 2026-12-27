import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme/tokens';
import { Text } from '../Text';

/** Узкая колонка букв справа: нажатие ведёт к первой строке на эту букву. */
export function LetterIndex({ letters, onPick }: { letters: string[]; onPick: (letter: string) => void }) {
  if (letters.length < 4) return null;
  return (
    <View style={styles.col} accessibilityLabel="Переход по буквам">
      {letters.map((l) => (
        <Pressable key={l} accessibilityRole="button" accessibilityLabel={`К букве ${l}`} onPress={() => onPick(l)} hitSlop={4} style={styles.item}>
          <Text variant="captionStrong" color="muted">
            {l}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { backgroundColor: colors.bg, borderRadius: radius.sm, position: 'absolute', top: 8, right: 0, bottom: 8, justifyContent: 'center', paddingVertical: 2 },
  item: { alignItems: 'center', justifyContent: 'center', minHeight: 16, paddingHorizontal: 4 },
});
