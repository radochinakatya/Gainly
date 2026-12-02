import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { TrashIcon } from 'phosphor-react-native';
import { colors, radius } from '../../theme/tokens';

type Props = {
  children: ReactNode;
  onDelete: () => void;
  /** Что удаляется: для озвучки действия. */
  label: string;
  radiusSize?: number;
  /** Выключено — просто показывает содержимое (нечего удалять). */
  enabled?: boolean;
};

/**
 * Смахивание влево удаляет строку: под пальцем проявляется красная панель с корзиной,
 * дотянул — удалилось, и в приложении остаётся «Вернуть». После удаления строка сразу
 * возвращается на место (важно для шапки приёма пищи: сама она остаётся на экране).
 */
export function SwipeDelete({ children, onDelete, label, radiusSize = radius.md, enabled = true }: Props) {
  const ref = useRef<SwipeableMethods>(null);
  if (!enabled) return <>{children}</>;
  return (
    <Swipeable
      ref={ref}
      overshootRight={false}
      rightThreshold={72}
      friction={1.2}
      onSwipeableOpen={() => {
        onDelete();
        ref.current?.close();
      }}
      renderRightActions={() => (
        <View style={styles.panel} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <TrashIcon size={22} color={colors.danger} />
        </View>
      )}
      containerStyle={{ borderRadius: radiusSize, overflow: 'hidden' }}
    >
      <View style={{ backgroundColor: colors.surface }} accessible={false} accessibilityActions={[{ name: 'delete', label: `Удалить: ${label}` }]} onAccessibilityAction={onDelete}>
        {children}
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center', width: 88 },
});
