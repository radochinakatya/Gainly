import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { XIcon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '../../theme/tokens';
import { goBack } from '../Page/Page';
import { Text } from '../Text';

type Props = { title?: string; handle?: boolean; children: ReactNode; onClose?: () => void; gap?: number };

/**
 * Шторка как отдельный экран (presentation: transparentModal): затемнённый фон и лист снизу.
 * Так «Изменить запись» и «Что отметить?» открываются по ссылке и закрываются кнопкой «назад».
 */
export function SheetRoute({ title, handle, children, onClose, gap = space.md }: Props) {
  const { bottom } = useSafeAreaInsets();
  const close = onClose ?? goBack;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      <Pressable style={styles.overlay} onPress={close} accessibilityRole="button" accessibilityLabel="Закрыть" />
      <View collapsable={false} style={[styles.sheet, { paddingBottom: Math.max(bottom, space.md) + space.xs }]} accessibilityViewIsModal>
        {handle ? <View style={styles.handle} /> : null}
        {title ? (
          <View style={styles.head}>
            <Text variant="h2" accessibilityRole="header">
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={close} style={styles.close} hitSlop={4}>
              <XIcon size={18} color={colors.ink} weight="bold" />
            </Pressable>
          </View>
        ) : null}
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap }} bounces={false}>
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Закрыть шторку и открыть другой экран поверх основного. */
export function closeThen(href: Parameters<typeof router.push>[0]) {
  if (router.canGoBack()) router.back();
  setTimeout(() => router.push(href), 0);
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  overlay: { backgroundColor: colors.overlay, flex: 1 },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, elevation: 8, zIndex: 2, maxHeight: '92%', paddingTop: space.sm, paddingHorizontal: space.md },
  handle: { backgroundColor: colors.track, borderRadius: radius.full, alignSelf: 'center', width: 40, height: 4, marginBottom: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: space.sm },
  close: { backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
});
