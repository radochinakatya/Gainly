import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowRightIcon } from 'phosphor-react-native';
import { OnboardingTop } from '../../features/profile/components/OnboardingTop';
import { allowedDeficits, DEFICIT_OPTIONS, effectiveDeficit, GOAL_OPTIONS } from '../../features/profile/lib/calcNorm';
import { draftBmi, useOnboarding } from '../../features/profile/onboarding';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { CheckBox, Chip } from '../../shared/ui/controls/controls';
import { Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

const DEFICIT_NAME: Record<number, string> = { 10: 'Мягкий', 15: 'Умеренный', 20: 'Заметный' };

/** 3. Онбординг: цель, дефицит и подтверждение. */
export default function OnboardingGoal() {
  const { draft, set } = useOnboarding();
  const bmi = draftBmi(draft);
  const allowed = allowedDeficits(bmi);
  const shown = effectiveDeficit(bmi, draft.deficit);

  return (
    <Page
      gap={space.md + 4}
      header={<OnboardingTop step={3} />}
      bottom={<Button label="Посчитать норму" icon={ArrowRightIcon} size="lg" fullWidth disabled={!draft.consent} onPress={() => router.push('/onboarding/norm')} />}
    >
      <Text variant="h1">Чего хочешь</Text>

      <View accessibilityRole="radiogroup" accessibilityLabel="Цель" style={styles.goals}>
        {GOAL_OPTIONS.map((g) => {
          const on = g.value === draft.goal;
          return (
            <Pressable key={g.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ goal: g.value })} style={[styles.goal, { backgroundColor: on ? colors[g.tint] : colors.surface }]}>
              <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {g.title}
              </Text>
              <Text variant="caption" color="inkSoft">
                {g.sub}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {draft.goal === 'cut' ? (
        <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Дефицит калорий">
          <Text variant="bodySStrong">Какой дефицит калорий</Text>
          <Text variant="caption" color="muted">
            Это не значит, что похудеть обязательно нужно. Стартуй с мягкого, а потом смотри на вес за несколько недель.
          </Text>
          {allowed.length === 0 ? (
            <Text variant="bodyS" color="danger">
              При таком весе и росте дефицит не нужен: калории посчитаю на поддержание.
            </Text>
          ) : (
            <View style={styles.wrap}>
              {DEFICIT_OPTIONS.map((d) => (
                <Chip key={d} role="radio" label={`${DEFICIT_NAME[d]}, −${d}%`} selected={shown === d} onPress={() => allowed.includes(d) && set({ deficit: d })} style={{ opacity: allowed.includes(d) ? 1 : 0.4 }} />
              ))}
            </View>
          )}
          {allowed.length > 0 && allowed.length < DEFICIT_OPTIONS.length ? (
            <Text variant="caption" color="muted">
              При твоём индексе массы тела большой дефицит недоступен.
            </Text>
          ) : null}
        </View>
      ) : null}

      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: draft.consent }} onPress={() => set({ consent: !draft.consent })} style={styles.consent}>
        <CheckBox checked={draft.consent} />
        <Text variant="bodyS" style={{ flex: 1 }}>
          Мне есть 18 лет, я не беременна и не кормлю грудью, у меня нет расстройства пищевого поведения и состояний, при которых питанием должен заниматься врач. Норма калорий — отправная точка, а не медицинская рекомендация.
        </Text>
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  goals: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  goal: { borderRadius: radius.lg, flexGrow: 1, justifyContent: 'space-between', gap: space.xs, width: '48.5%', minHeight: 96, padding: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  consent: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.sm },
});
