import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { space, type ColorName } from '../../theme/tokens';
import { Card } from '../Card';
import { Text } from '../Text';

type TileColor = 'activitySoft' | 'waterSoft' | 'bodySoft';

const INK: Record<TileColor, ColorName> = { activitySoft: 'activityInk', waterSoft: 'waterInk', bodySoft: 'bodyInk' };

type StatTileProps = {
  color: TileColor;
  title: string;
  value: string;
  unit?: string;
  caption?: string;
  action?: ReactNode;
  children?: ReactNode;
  onPress?: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
};

/** Плитка раздела на главном экране: заголовок, крупное число, подпись и свой «хвост». */
export function StatTile({ color, title, value, unit, caption, action, children, onPress, label, style }: StatTileProps) {
  const ink = INK[color];
  return (
    <Card color={color} onPress={onPress} style={[styles.tile, style]} accessibilityRole={onPress ? 'button' : 'summary'} accessibilityLabel={label}>
      <View style={styles.row}>
        <Text variant="bodySStrong" color={ink}>
          {title}
        </Text>
        {action}
      </View>
      <Text variant="h1">
        {value}
        {unit ? (
          <Text variant="bodySStrong" color={ink}>
            {' '}
            {unit}
          </Text>
        ) : null}
      </Text>
      {caption ? (
        <Text variant="caption" color={ink}>
          {caption}
        </Text>
      ) : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, gap: space.xxs, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
});
