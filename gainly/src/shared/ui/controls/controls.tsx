import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CheckIcon, MinusIcon, PlusIcon } from 'phosphor-react-native';
import { colors, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

// ---------- Segmented: «таблетки» с одним выбранным значением ----------

type SegOption<T extends string> = { value: T; label: string };
type SegmentedProps<T extends string> = {
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** Подложка: белая (по умолчанию), цвет линий или светлый фон. */
  tone?: 'surface' | 'line' | 'bg' | 'foodSoft' | 'accentSoft';
  height?: number;
  style?: StyleProp<ViewStyle>;
};

export function Segmented<T extends string>({ options, value, onChange, label, tone = 'surface', height = 36, style }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segTrack, { backgroundColor: colors[tone] }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, { height }, on && styles.segOn]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant={on ? 'bodySStrong' : 'bodyS'} style={{ fontFamily: on ? undefined : 'Manrope_500Medium', color: on ? colors.surface : colors.ink }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Вкладки с белым выбранным «ползунком» (подложка цвета линий). */
export function SegmentedLight<T extends string>({ options, value, onChange, label, tone = 'line', height = 36 }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.segTrack, { backgroundColor: colors[tone] }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[styles.segItem, { height }, on && { backgroundColor: colors.surface }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant={on ? 'bodySStrong' : 'bodyS'} style={{ fontFamily: on ? 'Manrope_700Bold' : 'Manrope_500Medium' }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Chip ----------

type ChipProps = { label: string; selected?: boolean; onPress?: () => void; height?: number; selectedColor?: string; role?: 'button' | 'radio' | 'checkbox' | 'tab'; style?: StyleProp<ViewStyle> };

export function Chip({ label, selected, onPress, height = 40, selectedColor = colors.ink, role = 'button', style }: ChipProps) {
  const ink = selectedColor === colors.ink;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'tab' ? { selected } : role === 'button' ? { selected } : { checked: selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? selectedColor : colors.surface, height }, style]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="bodySStrong" style={{ color: selected && ink ? colors.surface : colors.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}

// ---------- Round buttons ----------

type StepButtonProps = { kind: 'minus' | 'plus' | 'custom'; onPress: () => void; label: string; size?: number; bg?: string; children?: ReactNode; onLongPress?: () => void };

/** Круглая кнопка «−» / «+» (шаг граммов, веса, повторов). */
export function StepButton({ kind, onPress, label, size = 36, bg = colors.bg, children, onLongPress }: StepButtonProps) {
  const Icon = kind === 'minus' ? MinusIcon : PlusIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => [styles.step, { backgroundColor: bg, width: size, height: size }, pressed && styles.pressed]}
    >
      {children ?? <Icon size={Math.round(size * 0.45)} color={colors.ink} weight="bold" />}
    </Pressable>
  );
}

/** Круглая кнопка с иконкой в шапке (48 px). */
export function RoundButton({ icon: IconC, label, onPress, bg = colors.surface, size = 48, iconSize = 20, color = colors.ink }: { icon: React.ComponentType<{ size?: number; color?: string; weight?: 'regular' | 'bold' | 'fill' }>; label: string; onPress: () => void; bg?: string; size?: number; iconSize?: number; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, { backgroundColor: bg, width: size, height: size }, pressed && styles.pressed]}>
      <IconC size={iconSize} color={color} />
    </Pressable>
  );
}

// ---------- Switch ----------

export function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={6}
      style={[styles.switchTrack, { backgroundColor: value ? colors.ink : colors.track, justifyContent: value ? 'flex-end' : 'flex-start' }]}
    >
      <View style={styles.switchKnob} />
    </Pressable>
  );
}

// ---------- CheckCircle: круглая отметка привычки ----------

export function CheckCircle({ checked, onPress, label, size = 36 }: { checked: boolean; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onPress}
      hitSlop={4}
      style={[styles.check, { backgroundColor: checked ? colors.activity : colors.surface, borderColor: checked ? colors.activity : colors.track, width: size, height: size }]}
    >
      {checked ? <CheckIcon size={Math.round(size * 0.45)} color={colors.ink} weight="bold" /> : null}
    </Pressable>
  );
}

/** Квадратная отметка выбора в списках (выбор упражнений). */
export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.box, { backgroundColor: checked ? colors.ink : colors.surface, borderColor: checked ? colors.ink : colors.track }]}>
      {checked ? <CheckIcon size={14} color={colors.surface} weight="bold" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  segTrack: { borderRadius: radius.full, flexDirection: 'row', gap: space.xxs, padding: space.xxs },
  segItem: { borderRadius: radius.full, flex: 1, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.ink },
  chip: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  step: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.96 }] },
  switchTrack: { borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', width: 52, height: 32, padding: 4 },
  switchKnob: { backgroundColor: colors.surface, borderRadius: radius.full, width: 24, height: 24 },
  check: { borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: radius.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center', width: 24, height: 24 },
});
