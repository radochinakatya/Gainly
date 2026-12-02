import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { formatNumber } from '../../../shared/lib/format';
import { colors } from '../../../shared/theme/tokens';
import { Text } from '../../../shared/ui/Text';
import type { Macros } from '../../profile/lib/calcNorm';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Геометрия из дизайна: r = 38 в рамке 96, длина каждой дуги 65,6 из окружности 238,8; поворот дуги в градусах.
const VIEW = 96;
const R = 38;
const STROKE = 12;
const CIRC = 2 * Math.PI * R;
export const SEGMENT = 65.6;
const ARCS = [
  { key: 'protein', color: colors.protein, rotation: -139.5 },
  { key: 'fat', color: colors.fat, rotation: -19.5 },
  { key: 'carbs', color: colors.carbs, rotation: 100.5 },
] as const;

/** Доля заполнения дуги: съедено / норма, от 0 до 1. */
export const arcFill = (eaten: number, norm: number) => (norm > 0 ? Math.min(1, Math.max(0, eaten / norm)) : 0);

function Arc({ color, rotation, fill, progress }: { color: string; rotation: number; fill: number; progress: { value: number } }) {
  const props = useAnimatedProps(() => ({ strokeDasharray: [Math.max(0, SEGMENT * fill * progress.value), CIRC] }));
  return (
    <>
      <Circle cx={48} cy={48} r={R} stroke={colors.foodSoft} strokeWidth={STROKE} strokeLinecap="round" fill="none" strokeDasharray={[SEGMENT, CIRC - SEGMENT]} rotation={rotation} origin="48, 48" />
      {fill > 0 ? <AnimatedCircle cx={48} cy={48} r={R} stroke={color} strokeWidth={STROKE} strokeLinecap="round" fill="none" rotation={rotation} origin="48, 48" animatedProps={props} /> : null}
    </>
  );
}

/** Кольцо «съедено»: три дуги (белки, жиры, углеводы), каждая заполняется по своей норме и плавно вырастает при показе. */
export function MacroRing({ eaten, norm, size = 96 }: { eaten: Macros; norm: Macros; size?: number }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    progress.value = reduced ? 1 : withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [progress, reduced]);
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Съедено ${formatNumber(Math.round(eaten.kcal))} ккал. Белки ${Math.round(eaten.protein)} из ${norm.protein} г, жиры ${Math.round(eaten.fat)} из ${norm.fat}, углеводы ${Math.round(eaten.carbs)} из ${norm.carbs}`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
        {ARCS.map((a) => (
          <Arc key={a.key} color={a.color} rotation={a.rotation} fill={arcFill(eaten[a.key], norm[a.key])} progress={progress} />
        ))}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text variant="h3" style={{ lineHeight: 22 }}>
          {formatNumber(Math.round(eaten.kcal))}
        </Text>
        <Text variant="captionStrong" color="foodInk">
          съедено
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center' } });
