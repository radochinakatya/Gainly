import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { getFeeling, saveFeeling } from '../../features/nutrition/repo';
import { MEAL_GEN, MEALS } from '../../features/nutrition/types';
import { today } from '../../shared/lib/dates';
import type { Meal } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { SheetRoute } from '../../shared/ui/BottomSheet/SheetRoute';
import { Button } from '../../shared/ui/Button';
import { Text } from '../../shared/ui/Text';

/** Шкала 1–10: «Голод перед едой» и «Сытость после». */
function RatingScale({ label, value, onChange, low, high }: { label: string; value?: number; onChange: (v: number | undefined) => void; low: string; high: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.scale}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const on = value === n;
          return (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} из 10`} accessibilityState={{ checked: on }} onPress={() => onChange(on ? undefined : n)} style={[styles.dot, { backgroundColor: on ? colors.ink : colors.surface }]}>
              <Text variant="bodySStrong" style={{ color: on ? colors.surface : colors.ink }}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Text variant="caption" color="muted">
          {low}
        </Text>
        <Text variant="caption" color="muted">
          {high}
        </Text>
      </View>
    </View>
  );
}

/** Шторка «Голод и сытость» (открывается из дневника и из напоминания через 20 минут). */
export default function Feeling() {
  const p = useLocalSearchParams<{ date?: string; meal?: Meal }>();
  const date = p.date ?? today();
  const meal: Meal = p.meal && MEALS.includes(p.meal) ? p.meal : 'dinner';
  const [hunger, setHunger] = useState<number | undefined>();
  const [full, setFull] = useState<number | undefined>();

  useEffect(() => {
    getFeeling(date, meal).then((f) => {
      setHunger(f?.hungerBefore);
      setFull(f?.fullnessAfter);
    });
  }, [date, meal]);

  return (
    <SheetRoute title={`Как после ${MEAL_GEN[meal]}?`} handle>
      <RatingScale label="Голод перед едой" value={hunger} onChange={setHunger} low="1 — не хотелось есть" high="10 — очень голодна" />
      <RatingScale label="Сытость после" value={full} onChange={setFull} low="1 — всё ещё голодна" high="10 — переела" />
      <Button
        label="Сохранить"
        size="lg"
        fullWidth
        onPress={async () => {
          await saveFeeling({ date, meal, hungerBefore: hunger, fullnessAfter: full });
          router.back();
        }}
      />
    </SheetRoute>
  );
}

const styles = StyleSheet.create({
  scale: { flexDirection: 'row', gap: 4 },
  dot: { borderRadius: radius.sm, flex: 1, alignItems: 'center', justifyContent: 'center', height: 44 },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
});
