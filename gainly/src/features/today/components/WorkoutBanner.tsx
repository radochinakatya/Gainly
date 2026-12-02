import { StyleSheet, View } from 'react-native';
import { ArrowRightIcon, CheckIcon } from 'phosphor-react-native';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Card } from '../../../shared/ui/Card';
import { Text } from '../../../shared/ui/Text';

type Props = { caption: string; title: string; done?: boolean; onPress?: () => void };

/** Тёмный баннер «Сегодня в 18:30, 6 упражнений — Ноги и ягодицы». */
export function WorkoutBanner({ caption, title, done, onPress }: Props) {
  return (
    <Card onPress={onPress} style={styles.card} accessibilityRole="button" accessibilityLabel={`${title}. ${caption}`}>
      <View style={styles.flex}>
        <Text variant="caption" style={styles.caption}>
          {caption}
        </Text>
        <Text variant="h2" color="surface">
          {title}
        </Text>
      </View>
      <View style={[styles.arrow, done && { backgroundColor: colors.activity }]}>
        {done ? <CheckIcon size={20} color={colors.ink} weight="bold" /> : <ArrowRightIcon size={20} color={colors.ink} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.nav, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  flex: { flex: 1 },
  caption: { color: colors.navInk },
  arrow: { backgroundColor: colors.training, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 48, height: 48 },
});
