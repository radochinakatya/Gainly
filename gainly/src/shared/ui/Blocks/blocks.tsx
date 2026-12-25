import type { ComponentType, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CaretRightIcon } from 'phosphor-react-native';
import { colors, radius, space, type ColorName } from '../../theme/tokens';
import { formatNum, formatNumber } from '../../lib/format';
import type { Nutrients } from '../../db/types';
import { Button } from '../Button';
import { Text } from '../Text';

type IconC = ComponentType<{ size?: number; color?: string; weight?: 'regular' | 'bold' | 'fill' }>;

// ---------- плитка с иконкой: 40 × 40, скругление 12 ----------

export function IconTile({ icon: I, bg = colors.bg, size = 40, iconSize = 20, children }: { icon?: IconC; bg?: string; size?: number; iconSize?: number; children?: ReactNode }) {
  return (
    <View style={[styles.tile, { backgroundColor: bg, width: size, height: size }]}>
      {I ? <I size={iconSize} color={colors.ink} /> : children}
    </View>
  );
}

// ---------- строка списка: плитка, два текста, справа значение/стрелка ----------

type RowProps = {
  title: string;
  sub?: string;
  subColor?: ColorName;
  left?: ReactNode;
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  divider?: boolean;
  label?: string;
  titleStyle?: 'body' | 'strong';
};

export function ListRow({ title, sub, subColor = 'muted', left, right, chevron, onPress, divider, label, titleStyle = 'strong' }: RowProps) {
  const content = (
    <>
      {left}
      <View style={styles.rowText}>
        <Text variant={titleStyle === 'strong' ? 'bodySStrong' : 'bodyS'} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text variant="caption" color={subColor} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
      {chevron ? <CaretRightIcon size={16} color={colors.muted} /> : null}
    </>
  );
  const style = [styles.row, divider && styles.divider];
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? `${title}${sub ? `. ${sub}` : ''}`} onPress={onPress} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

/** Белый список со скруглением 20: строки внутри разделены тонкой линией. */
export function ListCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.listCard, style]}>{children}</View>;
}

// ---------- полоски прогресса ----------

export function SegmentBar({ total, filled, current, height = 6, filledColor = colors.ink, currentColor = colors.accent, emptyColor = colors.trackSoft, gap = 4, label }: { total: number; filled: number; current?: number; height?: number; filledColor?: string; currentColor?: string; emptyColor?: string; gap?: number; label?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: filled }} style={{ flexDirection: 'row', gap, flex: 1 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ backgroundColor: i < filled ? filledColor : i === current ? currentColor : emptyColor, borderRadius: radius.full, flex: 1, height }} />
      ))}
    </View>
  );
}

export function Bar({ value, max, color, track = colors.surface, height = 4 }: { value: number; max: number; color: string; track?: string; height?: number }) {
  const w = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View style={{ backgroundColor: track, borderRadius: radius.full, height, overflow: 'hidden' }}>
      <View style={{ backgroundColor: color, borderRadius: radius.full, height, width: `${w}%` }} />
    </View>
  );
}

// ---------- КБЖУ в ряд: «121 ккал · 17 белки · …» ----------

type MacroRowProps = { n: Nutrients; size?: 'sm' | 'md' | 'lg'; labels?: 'long' | 'short'; textColor?: ColorName; subColor?: ColorName; style?: StyleProp<ViewStyle>; digits?: 0 | 1 };

const MACRO_SIZE = { sm: 16, md: 20, lg: 24 } as const;

/** Четыре числа в сетке: ккал, белки, жиры, углеводы. */
export function MacroNumbers({ n, size = 'md', labels = 'long', textColor = 'ink', subColor = 'foodInk', style }: MacroRowProps) {
  const cells: [string, string][] = [
    [formatNumber(Math.round(n.kcal)), 'ккал'],
    [formatNum(n.protein), labels === 'long' ? 'белки' : 'белки, г'],
    [formatNum(n.fat), labels === 'long' ? 'жиры' : 'жиры, г'],
    [formatNum(n.carbs), labels === 'long' ? 'углев.' : 'углев., г'],
  ];
  return (
    <View accessibilityLiveRegion="polite" style={[styles.macroGrid, style]}>
      {cells.map(([v, l]) => (
        <View key={l} style={styles.macroCell}>
          <Text variant="bodyStrong" color={textColor} style={{ fontFamily: 'Manrope_700Bold', fontSize: MACRO_SIZE[size], lineHeight: MACRO_SIZE[size] + 8 }}>
            {v}
          </Text>
          <Text variant="caption" color={subColor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {l}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------- пустое состояние ----------

export function EmptyState({ icon: I, title, text, action }: { icon?: IconC; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      {I ? <IconTile icon={I} size={56} iconSize={28} bg={colors.surface} /> : null}
      <Text variant="h3" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {text ? (
        <Text variant="bodyS" color="muted" style={{ textAlign: 'center' }}>
          {text}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

/** Заметка-плашка цветом раздела: подсказки и пояснения («Утром натощак…»). */
export function Note({ children, tone = 'accentSoft', ink = 'accentInk', style }: { children: ReactNode; tone?: 'accentSoft' | 'bodySoft' | 'successSoft' | 'warningSoft' | 'foodSoft' | 'waterSoft'; ink?: ColorName; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.note, { backgroundColor: colors[tone] }, style]}>
      {typeof children === 'string' ? (
        <Text variant="bodyS" color={ink}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingVertical: space.sm - 2 },
  rowText: { flex: 1, minWidth: 0 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  listCard: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.sm, paddingVertical: space.xxs },
  macroGrid: { flexDirection: 'row', gap: space.xs },
  macroCell: { flex: 1, alignItems: 'center' },
  empty: { alignItems: 'center', gap: space.xs, paddingVertical: space.xl, paddingHorizontal: space.md },
  note: { borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.md },
});

/** Заглушка на время загрузки: серые блоки на месте будущих карточек (раздел «Состояния» в ТЗ). */
export function Skeleton({ height = 96, radiusSize = radius.xl, style }: { height?: number; radiusSize?: number; style?: StyleProp<ViewStyle> }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ backgroundColor: colors.line, borderRadius: radiusSize, height }, style]} />;
}

/** Ошибка чтения: вместо пустого скелетона человек видит причину и может повторить. */
export function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.bg, flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.lg }}>
      <Text variant="h3" style={{ textAlign: 'center' }}>
        Не получилось загрузить данные
      </Text>
      <Text variant="bodyS" color="muted" style={{ textAlign: 'center' }}>
        {message}
      </Text>
      <Button label="Повторить" onPress={onRetry} />
    </View>
  );
}

/** Каркас экрана вкладки, пока читаются данные. */
export function ScreenSkeleton({ blocks = [48, 200, 128, 128, 72] }: { blocks?: number[] }) {
  return (
    <View accessibilityLabel="Загрузка" accessibilityState={{ busy: true }} style={{ backgroundColor: colors.bg, flex: 1, gap: space.sm, paddingTop: 64, paddingHorizontal: space.md }}>
      {blocks.map((h, i) => (
        <Skeleton key={i} height={h} radiusSize={i === 0 ? radius.md : radius.xl} style={i === 0 ? { width: '55%' } : undefined} />
      ))}
    </View>
  );
}
