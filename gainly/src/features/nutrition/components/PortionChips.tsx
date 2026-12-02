import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors, fonts, radius, space } from '../../../shared/theme/tokens';
import { Chip, StepButton } from '../../../shared/ui/controls/controls';
import { Text } from '../../../shared/ui/Text';
import { parseNumber } from '../../../shared/lib/parseNumber';

const PRESETS = [50, 100, 150, 200];

/** Быстрые порции: 50 / 100 / 150 / 200 г. */
export function PortionChips({ grams, onChange, unit = 'г', height = 40, bg = colors.bg }: { grams: number; onChange: (g: number) => void; unit?: string; height?: number; bg?: string }) {
  return (
    <View style={styles.chips}>
      {PRESETS.map((g) => (
        <Chip key={g} label={`${g} ${unit}`} selected={grams === g} onPress={() => onChange(g)} height={height} style={{ backgroundColor: grams === g ? colors.ink : bg, flex: 1, paddingHorizontal: 0 }} />
      ))}
    </View>
  );
}

type GramsProps = { grams: number; onChange: (g: number) => void; unit?: string; step?: number; size?: 'lg' | 'md'; min?: number };

/** Граммы: «−», крупное число (можно вписать вручную) и «+». Шаг 5 г. */
export function GramsInput({ grams, onChange, unit = 'г', step = 5, size = 'lg', min = 5 }: GramsProps) {
  const [text, setText] = useState(String(grams));
  const [seen, setSeen] = useState(grams);
  if (grams !== seen) {
    // граммы поменяли кнопками или чипами: подстраиваем текст
    setSeen(grams);
    if (parseNumber(text) !== grams) setText(String(grams).replace('.', ','));
  }
  const big = size === 'lg';
  const btn = big ? 56 : 48;
  return (
    <View style={styles.row}>
      <StepButton kind="minus" label={`Меньше на ${step} ${unit}`} size={btn} onPress={() => onChange(Math.max(min, grams - step))} />
      <View style={styles.center}>
        <TextInput
          accessibilityLabel={unit === 'мл' ? 'Миллилитры' : 'Граммы'}
          value={text}
          onChangeText={(t) => {
            const clean = t.replace(/[^0-9.,]/g, '');
            setText(clean);
            const n = parseNumber(clean);
            if (n != null && n > 0) onChange(n);
          }}
          onBlur={() => setText(String(grams).replace('.', ','))}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={[styles.input, { fontSize: big ? 48 : 40, lineHeight: big ? 52 : 44, minWidth: big ? 90 : 80 }]}
        />
        <Text variant="h3" color="muted" style={{ fontFamily: fonts.semibold }}>
          {unit}
        </Text>
      </View>
      <StepButton kind="plus" label={`Больше на ${step} ${unit}`} size={btn} onPress={() => onChange(grams + step)} />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  center: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: space.xxs },
  input: { fontFamily: fonts.bold, textAlign: 'right', letterSpacing: -1, fontVariant: ['tabular-nums'], color: colors.ink, borderRadius: radius.xs, padding: 0 },
});
