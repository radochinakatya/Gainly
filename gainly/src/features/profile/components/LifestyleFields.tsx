import { Pressable, StyleSheet, View } from 'react-native';
import type { Lifestyle } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Chip } from '../../../shared/ui/controls/controls';
import { Text } from '../../../shared/ui/Text';
import { DAILY_OPTIONS, STEPS_BANDS, WORKOUT_BANDS, WORKOUT_LEN } from '../lib/calcNorm';

type Props = { value: Lifestyle; onChange: (patch: Partial<Lifestyle>) => void };

/** Вопросы об активности: шаги, тренировки, привычный день. Общие для онбординга и профиля. */
export function LifestyleFields({ value: l, onChange }: Props) {
  return (
    <>
      <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Шагов в день">
        <Text variant="bodySStrong">Сколько шагов в день в среднем</Text>
        <Text variant="caption" color="muted">
          Средний показатель за последние 2–4 недели, не самый активный день. Посмотри в приложении здоровья на телефоне.
        </Text>
        <View style={styles.wrap}>
          {STEPS_BANDS.map((s) => (
            <Chip key={s.value} role="radio" label={s.label} selected={l.steps === s.value} onPress={() => onChange({ steps: s.value })} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Тренировок в неделю">
        <Text variant="bodySStrong">Сколько полноценных тренировок в неделю</Text>
        <Text variant="caption" color="muted">
          Силовая, функциональная и похожие. Разминка на 10 минут не считается.
        </Text>
        <View style={styles.wrap}>
          {WORKOUT_BANDS.map((w) => (
            <Chip key={w.value} role="radio" label={w.label} selected={l.workouts === w.value} onPress={() => onChange({ workouts: w.value })} />
          ))}
        </View>
      </View>

      {l.workouts !== '0' ? (
        <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Длительность тренировки">
          <Text variant="bodySStrong">Сколько длится одна тренировка</Text>
          <View style={styles.wrap}>
            {WORKOUT_LEN.map((w) => (
              <Chip key={w.value} role="radio" label={w.label} selected={l.workoutLen === w.value} onPress={() => onChange({ workoutLen: w.value })} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Активность в течение дня">
        <Text variant="bodySStrong">Как проходит твой обычный день</Text>
        {DAILY_OPTIONS.map((d) => {
          const on = l.daily === d.value;
          return (
            <Pressable key={d.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange({ daily: d.value })} style={[styles.card, { borderColor: on ? colors.ink : colors.surface }]}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {d.title}
                </Text>
                <Text variant="caption" color="muted">
                  {d.sub}
                </Text>
              </View>
              <View style={styles.radio}>{on ? <View style={styles.dot} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: 14 },
  radio: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', width: 20, height: 20 },
  dot: { backgroundColor: colors.ink, borderRadius: radius.full, width: 10, height: 10 },
});
