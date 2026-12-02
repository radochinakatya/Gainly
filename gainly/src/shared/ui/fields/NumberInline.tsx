import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { parseNumber } from '../../lib/parseNumber';
import { colors, fonts, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

type Props = {
  value: number | null;
  onValue: (n: number) => void;
  unit?: string;
  label: string;
  width?: number;
  maxLength?: number;
  /** Меньше этого значения в данные не попадает, при уходе из поля подставляется минимум. */
  min?: number;
  /** Только целые числа (повторы, подходы). */
  integer?: boolean;
};

const show = (v: number | null) => (v == null ? '' : String(Math.round(v * 100) / 100).replace('.', ','));

/**
 * Число, которое можно набрать с клавиатуры (61,4 или 61.4) или поменять кнопками рядом.
 * Пока человек печатает, текст остаётся как есть; пустое поле при уходе возвращает прежнее значение.
 */
export function NumberInline({ value, onValue, unit, label, width = 96, maxLength = 6, min = 0, integer = false }: Props) {
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  const [focused, setFocused] = useState(false);
  // значение поменяли кнопками: подстраиваем текст, но не мешаем печатать
  if (value !== seen) {
    setSeen(value);
    if (!focused || parseNumber(text) !== value) setText(show(value));
  }
  return (
    <View style={[styles.box, { width }]}>
      <TextInput
        accessibilityLabel={label}
        value={text}
        keyboardType={integer ? 'number-pad' : 'decimal-pad'}
        maxLength={maxLength}
        selectTextOnFocus
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const n = parseNumber(text);
          if (n != null && n < min) onValue(min);
          setText(show(n != null && n < min ? min : value));
        }}
        onChangeText={(t) => {
          const clean = t.replace(integer ? /[^0-9]/g : /[^0-9.,]/g, '');
          setText(clean);
          const n = parseNumber(clean);
          if (n != null && n >= min) onValue(n);
        }}
        style={styles.input}
      />
      {unit ? (
        <Text variant="caption" color="muted">
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.bg, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xxs, height: 44, paddingHorizontal: space.xs },
  input: { textAlign: 'right', fontFamily: fonts.bold, fontSize: 18, fontVariant: ['tabular-nums'], color: colors.ink, flexShrink: 1, minWidth: 40, padding: 0 },
});
