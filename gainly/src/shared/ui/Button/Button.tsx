import {
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { buttonColors, radius, space } from '../../theme/tokens';
import { DotsThreeIcon, type Icon } from 'phosphor-react-native';
import { Text } from '../Text';

type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'soft' | 'danger' | 'outlineDanger' | 'ghost';

type ButtonSize = 'lg' | 'md' | 'sm';
const iconSize = { lg: 20, md: 18, sm: 16 };
const sizeStyles = StyleSheet.create({
  lg: { borderRadius: radius.xl, height: 64, paddingHorizontal: space.lg },
  md: { borderRadius: radius.md, height: 48, paddingHorizontal: space.md },
  sm: { borderRadius: radius.full, height: 40, paddingHorizontal: space.sm },
});

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: Icon;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon: IconComponent,
  loading = false,
  fullWidth = false,
  disabled = false,
  style,
  onPress,
  ...props
}: ButtonProps) {
  const c = buttonColors[variant];
  const isDisabled = disabled || loading;

  const LeftIcon = loading ? DotsThreeIcon : IconComponent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      collapsable={false}
      disabled={isDisabled}
      {...props}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        sizeStyles[size],
        { backgroundColor: pressed ? c.bgPressed : c.bg },
        'border' in c && { borderWidth: variant === 'outlineDanger' ? 2 : 1, borderColor: c.border },
        fullWidth && styles.fullWidth,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {LeftIcon && (
        <View pointerEvents="none">
          <LeftIcon size={iconSize[size]} color={c.fg} weight={loading ? 'bold' : 'regular'} />
        </View>
      )}

      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant={size === 'sm' ? 'bodySStrong' : 'bodyStrong'} style={{ color: c.fg }}>
        {loading ? 'Сохраняю' : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
