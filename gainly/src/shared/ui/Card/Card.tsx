import { Pressable, View, StyleSheet, ViewProps } from 'react-native';
import { colors, radius, space } from '../../theme/tokens';

type CardColor =
  | 'surface'
  | 'food'
  | 'foodSoft'
  | 'waterSoft'
  | 'activitySoft'
  | 'bodySoft'
  | 'trainingSoft'
  | 'accentSoft';

type CardVariant = 'default' | 'list';

type CardProps = ViewProps & {
  color?: CardColor;
  variant?: CardVariant;
  onPress?: () => void;
};

export function Card({
  color = 'surface',
  variant = 'default',
  onPress,
  children,
  style,
  ...props
}: CardProps) {
  const cardStyle = [styles[variant], { backgroundColor: colors[color] }, style];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
        {...props}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={cardStyle} {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  default: {
    borderRadius: radius.xl,
    padding: space.md,
  },
  list: {
    borderRadius: radius.lg,
    paddingVertical: space.xxs,
    paddingHorizontal: space.sm,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
});
