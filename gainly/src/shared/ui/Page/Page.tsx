import { router } from 'expo-router';
import { type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

/** Экран-страница: фон, безопасные зоны, прокрутка и кнопка внизу. */
export function Page({ header, children, bottom, scroll = true, gap = space.sm, contentStyle, tabbar, scrollRef }: PageProps) {
  const insets = useSafeAreaInsets();
  const reserve = tabbar ? 120 : insets.bottom + space.lg;
  const footerPad = Math.max(insets.bottom, space.sm) + space.xs;
  const body = (
    <View style={[styles.content, !scroll && styles.grow, { gap, paddingBottom: bottom != null ? space.md : reserve }, contentStyle]}>
      {header}
      {children}
    </View>
  );
  const footer = bottom ? (
    <View collapsable={false} style={[styles.bottom, { paddingBottom: footerPad }]}>
      {bottom}
    </View>
  ) : null;

  return (
    <View style={[styles.fill, { paddingTop: insets.top + space.xs }]}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={styles.fill}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { backgroundColor: colors.bg, flex: 1 },
  grow: { flex: 1 },
  content: { paddingHorizontal: space.md, paddingTop: space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48 },
  side: { justifyContent: 'center', width: 48, height: 48 },
  center: { flex: 1, alignItems: 'center' },
  bottom: { backgroundColor: colors.bg, gap: space.xs, paddingHorizontal: space.md, paddingTop: space.xs },
});
