import { useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { colors, fonts, radius, space } from '../../theme/tokens';
import { parseNumber } from '../../lib/parseNumber';
import { Text } from '../Text';

type Tone = 'surface' | 'foodSoft' | 'bg';

type FieldProps = Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  tone?: Tone;
  /** Крупное жирное значение (числа в сетке) или обычное. */
  big?: boolean;
  suffix?: string;
  style?: StyleProp<ViewStyle>;
  error?: string;
};

/** Поле: серая подпись сверху и значение под ней. Весь блок нажимается, как на макете. */
export function TextField({ label, value, onChangeText, tone = 'surface', big, suffix, style, error, ...input }: FieldProps) {
  return (
    <View style={[styles.box, { backgroundColor: colors[tone] }, style]}>
      <Text variant="caption" color={tone === 'foodSoft' ? 'foodInk' : 'muted'}>
        {label}
      </Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholderTextColor={colors.disabled}
          style={[styles.input, big ? styles.big : styles.normal]}
          {...input}
        />
        {suffix ? (
          <Text variant="bodyS" color="muted">
            {suffix}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type NumberFieldProps = Omit<FieldProps, 'value' | 'onChangeText' | 'onChange'> & {
  value: number | null;
  onValue: (n: number | null) => void;
};

/**
 * Числовое поле с десятичной запятой. Пока человек печатает, держим текст как есть
 * («61,» не должно превращаться в «61»), а наружу отдаём разобранное число.
 */
export function NumberField({ value, onValue, ...rest }: NumberFieldProps) {
  const show = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  // Внешнее значение изменилось не от набора (например, подставили прошлый замер): подстраиваем текст при рендере.
  if (value !== seen) {
    setSeen(value);
    if (parseNumber(text) !== value) setText(show(value));
  }
  return (
    <TextField
      {...rest}
      value={text}
      keyboardType="decimal-pad"
      onChangeText={(t) => {
        const clean = t.replace(/[^0-9.,]/g, '');
        setText(clean);
        onValue(parseNumber(clean));
      }}
    />
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, gap: 0, paddingHorizontal: space.md, paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  input: { color: colors.ink, flex: 1, minWidth: 0, minHeight: 28, padding: 0, margin: 0 },
  normal: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  big: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 28 },
});
