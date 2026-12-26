import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { XIcon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Ручка сверху вместо заголовка (как у «Изменить запись»). */
  handle?: boolean;
  children: ReactNode;
};

/** Шторка снизу: фон-затемнение, скругление 32 px сверху, закрывается по нажатию на фон. */
export function BottomSheet({ visible, onClose, title, handle, children }: Props) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Закрыть" accessibilityRole="button" />
        <View collapsable={false} style={[styles.sheet, { paddingBottom: Math.max(bottom, space.md) + space.xs }]} accessibilityViewIsModal>
          {handle ? <View style={styles.handle} /> : null}
          {title ? (
            <View style={styles.head}>
              <Text variant="h2">{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={onClose} style={styles.close} hitSlop={4}>
                <XIcon size={18} color={colors.ink} weight="bold" />
              </Pressable>
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body} bounces={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  overlay: { backgroundColor: colors.overlay, flex: 1 },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, elevation: 8, zIndex: 2, maxHeight: '90%', paddingTop: space.lg - space.xs, paddingHorizontal: space.md },
  handle: { backgroundColor: colors.track, borderRadius: radius.full, alignSelf: 'center', width: 40, height: 4, marginBottom: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  close: { backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  body: { gap: space.md, paddingBottom: space.xs },
});
