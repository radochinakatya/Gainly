import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { colors, typography, type ColorName, type TypographyVariant } from '../../theme/tokens';

type TextProps = RNTextProps & { variant?: TypographyVariant; color?: ColorName };

export function Text({ variant = 'body', color = 'ink', style, ...props }: TextProps) {
  return <RNText style={[typography[variant], { color: colors[color] }, style]} {...props} />;
}
