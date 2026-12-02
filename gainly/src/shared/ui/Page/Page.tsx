import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ArrowLeftIcon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '../../theme/tokens';
import { RoundButton } from '../controls/controls';
import { Text } from '../Text';

type HeaderProps = {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  /** Своя кнопка слева вместо «назад» (например, «свернуть»). */
  left?: ReactNode;
  right?: ReactNode;
  hideBack?: boolean;
  /** Свой центр шапки (например, выбор приёма пищи). */
  center?: ReactNode;
};

/** Шапка из дизайна: 48 px слева, заголовок по центру, 48 px справа. */
export function Header({ title, subtitle, onBack, left, right, hideBack, center }: HeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.side}>{left ?? (hideBack ? null : <RoundButton icon={ArrowLeftIcon} label="Назад" onPress={onBack ?? goBack} />)}</View>
      <View style={styles.center}>
        {center}
        {title ? (
          <Text variant="h3" numberOfLines={1} style={{ textAlign: 'center' }}>
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text variant="caption" color="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

/** Назад, а если экран открыт первым (глубокая ссылка) — на главную. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

type PageProps = {
  header?: ReactNode;
  children: ReactNode;
  /** Закреплённая внизу кнопка или блок (первичное действие экрана). */
  bottom?: ReactNode;
  scroll?: boolean;
  gap?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** Нижняя навигация перекрывает низ экрана — оставляем запас. */
  tabbar?: boolean;
};

/** Экран-страница: фон, безопасные зоны, прокрутка, клавиатура и закреплённая внизу кнопка. */
export function Page({ header, children, bottom, scroll = true, gap = space.sm, contentStyle, tabbar }: PageProps) {
  const insets = useSafeAreaInsets();
  // Пока открыта клавиатура, закреплённая кнопка не нужна: на Android она поднималась и закрывала поля ввода.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const [bottomH, setBottomH] = useState(96);
  const bottomOffset = Math.max(insets.bottom, space.sm) + space.xs;
  const reserve = bottom ? bottomH + bottomOffset + space.md : tabbar ? 120 : insets.bottom + space.lg;
  const body = (
    <View style={[styles.content, !scroll && styles.grow, { gap, paddingBottom: reserve }, contentStyle]}>
      {header}
      {children}
    </View>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      {scroll ? (
        <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: insets.top + space.xs }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.fill, { paddingTop: insets.top + space.xs }]}>{body}</View>
      )}
      {bottom && !keyboard ? (
        <View onLayout={(e) => setBottomH(Math.round(e.nativeEvent.layout.height))} style={[styles.bottom, { bottom: bottomOffset }]}>
          {bottom}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { backgroundColor: colors.bg, flex: 1 },
  grow: { flex: 1 },
  content: { paddingHorizontal: space.md, paddingTop: space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48 },
  side: { justifyContent: 'center', width: 48, height: 48 },
  center: { flex: 1, alignItems: 'center' },
  bottom: { position: 'absolute', left: space.md, right: space.md, gap: space.xs },
});
