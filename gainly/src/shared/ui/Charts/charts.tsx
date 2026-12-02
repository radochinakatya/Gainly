import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { colors } from '../../theme/tokens';

/** Мини-график без осей: линия и точка на конце (рабочие веса). */
export function Sparkline({ values, color, width = 56, height = 24 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length === 0) return <View style={{ width, height }} />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const range = hi - lo || 1;
  const step = values.length > 1 ? (width - 4) / (values.length - 1) : 0;
  const pts = values.map((v, i) => `${(2 + i * step).toFixed(1)},${(hi === lo ? height / 2 : height - 3 - ((v - lo) / range) * (height - 6)).toFixed(1)}`);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

type LineChartProps = {
  values: number[];
  /** Подписи по оси X: слева и справа. */
  from?: string;
  to?: string;
  unit?: string;
  color?: string;
  label: string;
  height?: number;
  /** Точки на каждом значении (замеры) или только на последнем (веса). */
  dots?: boolean;
  /** Подписи пределов с шагом: округляем вниз/вверх до этого значения. */
  niceStep?: number;
};

/** График с тремя линиями сетки, подписью верха/низа и точкой на последнем значении. */
export function LineChart({ values, from, to, unit = 'кг', color = colors.training, label, height = 140, dots, niceStep = 10 }: LineChartProps) {
  const [width, setWidth] = useState(326);
  if (values.length === 0) return null;
  const lo0 = Math.min(...values);
  const hi0 = Math.max(...values);
  const lo = Math.floor(lo0 / niceStep) * niceStep;
  let hi = Math.ceil(hi0 / niceStep) * niceStep;
  if (hi === lo) hi = lo + niceStep;
  const left = 8;
  const right = width - 8;
  const x = (i: number) => (values.length === 1 ? (left + right) / 2 : left + (i * (right - left)) / (values.length - 1));
  const top = 20;
  const bottom = height - 40;
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  const fmt = (n: number) => String(n).replace('.', ',');
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} accessibilityRole="image" accessibilityLabel={`${label}: от ${fmt(values[0])} до ${fmt(values[last])} ${unit}`}>
        {[top, (top + bottom) / 2, bottom].map((gy) => (
          <Line key={gy} x1={0} x2={width} y1={gy} y2={gy} stroke={colors.line} />
        ))}
        <SvgText x={0} y={top - 4} fontFamily="Manrope_400Regular" fontSize={12} fill={colors.muted}>
          {fmt(hi)} {unit}
        </SvgText>
        <SvgText x={0} y={bottom - 4} fontFamily="Manrope_400Regular" fontSize={12} fill={colors.muted}>
          {fmt(lo)} {unit}
        </SvgText>
        <Polyline points={pts} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        {dots ? values.slice(0, -1).map((v, i) => <Circle key={i} cx={x(i)} cy={y(v)} r={5} fill={colors.surface} stroke={color} strokeWidth={3} />) : null}
        <Circle cx={x(last)} cy={y(values[last])} r={6} fill={color} stroke={dots ? undefined : colors.surface} strokeWidth={dots ? 0 : 2.5} />
        {from ? (
          <SvgText x={8} y={height - 6} fontFamily="Manrope_400Regular" fontSize={12} fill={colors.muted}>
            {from}
          </SvgText>
        ) : null}
        {to ? (
          <SvgText x={width - 8} y={height - 6} textAnchor="end" fontFamily="Manrope_400Regular" fontSize={12} fill={colors.muted}>
            {to}
          </SvgText>
        ) : null}
      </Svg>
    </View>
  );
}
