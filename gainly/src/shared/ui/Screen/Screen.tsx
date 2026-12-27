import { ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabPad } from '../../hooks/useTabPad';
import { colors, space } from '../../theme/tokens';

/** Базовый экран: фон, безопасные зоны, скролл и запас под нижнюю навигацию. */
export function Screen({ contentContainerStyle, ...props }: ScrollViewProps) {
  const { top } = useSafeAreaInsets();
  const pad = useTabPad();
  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[
        { gap: space.sm, paddingTop: top + space.md, paddingHorizontal: space.md, paddingBottom: pad },
        contentContainerStyle,
      ]}
      showsVerticalScrollIndicator={false}
      {...props}
    />
  );
}
