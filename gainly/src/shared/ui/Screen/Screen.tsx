import { ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '../../theme/tokens';

/** Базовый экран: фон, безопасные зоны, скролл и запас под нижнюю навигацию. */
export function Screen({ contentContainerStyle, ...props }: ScrollViewProps) {
  const { top } = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[
        { gap: space.sm, paddingTop: top + space.md, paddingHorizontal: space.md, paddingBottom: 120 },
        contentContainerStyle,
      ]}
      showsVerticalScrollIndicator={false}
      {...props}
    />
  );
}
