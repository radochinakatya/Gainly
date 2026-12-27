import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OnboardingTop } from '../../features/profile/components/OnboardingTop';
import { adjustLabel, ageFromBirthYear, calcNorm, DAILY_OPTIONS, GOAL_TITLES, STEPS_BANDS } from '../../features/profile/lib/calcNorm';
import { draftNorm, finishOnboarding, useOnboarding } from '../../features/profile/onboarding';
import { formatNumber } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const GENITIVE = { cut: 'снижения веса', maintain: 'поддержания', recomp: 'рекомпозиции', bulk: 'набора мышц' } as const;

/** 4. Онбординг: твоя норма. */
export default function OnboardingNorm() {
  const { draft, reset } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const toast = useToast((s) => s.show);
  const d = useMemo(() => draftNorm(draft), [draft]);
  const { norm } = d;

  // «Для рекомпозиции норма была бы…»: соседняя цель, чтобы было с чем сравнить.
  const alt = draft.goal === 'recomp' ? 'cut' : 'recomp';
  const altNorm = calcNorm({
    sex: draft.sex,
    age: ageFromBirthYear(draft.birthYear ?? 1995),
    heightCm: draft.heightCm ?? 165,
    weightKg: draft.weightKg ?? 60,
    goal: alt,
    lifestyle: draft.lifestyle,
    deficit: draft.deficit,
  });

  const finish = async (manual: boolean) => {
    setBusy(true);
    try {
      await finishOnboarding(draft);
      reset();
      router.replace(manual ? '/settings?manual=1' : '/');
    } catch (e) {
      console.warn('onboarding save', e);
      toast({ message: 'Не получилось сохранить данные', sub: 'Проверь анкету и попробуй ещё раз' });
    } finally {
      setBusy(false);
    }
  };

  const steps = STEPS_BANDS.find((s) => s.value === draft.lifestyle.steps)?.label ?? '';
  const daily = DAILY_OPTIONS.find((x) => x.value === draft.lifestyle.daily)?.title.toLowerCase() ?? '';
  const macros = [
    { label: 'Белки', color: colors.protein, value: norm.protein },
    { label: 'Жиры', color: colors.fat, value: norm.fat },
    { label: 'Углеводы', color: colors.carbs, value: norm.carbs },
  ];
  const rows: [string, string][] = [
    ['Базовый обмен', `${formatNumber(d.bmr)} ккал`],
    [`Шаги, ${steps} в день`, `+${formatNumber(d.stepsKcal)} ккал`],
    ...(d.workoutKcal > 0 ? ([['Тренировки', `+${formatNumber(d.workoutKcal)} ккал`]] as [string, string][]) : []),
    ...(d.dailyKcal > 0 ? ([[`День: ${daily}`, `+${formatNumber(d.dailyKcal)} ккал`]] as [string, string][]) : []),
    ['Всего за день, с перевариванием пищи', `${formatNumber(d.tdee)} ккал`],
    [adjustLabel(draft.goal, d.adjust), `${formatNumber(norm.kcal)} ккал`],
    [`Белок ${draft.goal === 'cut' ? '2' : '1,8'} г и жиры 1 г на кг${d.conditional ? ` (условный вес ${Math.round(d.macroWeightKg)} кг)` : ' веса'}`, 'остальное углеводы'],
  ];

  return (
    <Page
      gap={space.md + 4}
      header={<OnboardingTop step={4} />}
      bottom={
        <>
          <Button label="Задать норму вручную" variant="ghost" fullWidth disabled={busy} onPress={() => finish(true)} style={{ height: 48 }} />
          <Button label="Начать" size="lg" fullWidth loading={busy} onPress={() => finish(false)} />
        </>
      }
    >
      <Text variant="h1">Твоя норма на день</Text>

      <View style={styles.hero} accessibilityLabel={`Норма: ${norm.kcal} ккал, белки ${norm.protein}, жиры ${norm.fat}, углеводы ${norm.carbs} грамм`}>
        <View style={{ gap: space.xxs }}>
          <Text variant="bodySStrong" color="foodInk">
            Калории
          </Text>
          <Text variant="numXl">{formatNumber(norm.kcal)}</Text>
        </View>
        <View style={styles.tiles}>
          {macros.map((m) => (
            <View key={m.label} style={styles.tile}>
              <View style={styles.legend}>
                <View style={[styles.dot, { backgroundColor: m.color }]} />
                <Text variant="caption" color="foodInk" numberOfLines={1} adjustsFontSizeToFit>
                  {m.label}
                </Text>
              </View>
              <Text variant="h3" numberOfLines={1}>
                {m.value} г
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.how}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingVertical: space.xs }}>
          Как посчитано
        </Text>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.howRow}>
            <Text variant="bodyS" color="muted" style={{ flex: 1 }}>
              {k}
            </Text>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', textAlign: 'right', flexShrink: 0, maxWidth: '45%' }}>
              {v}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="bodyS" color="muted">
        Для {GENITIVE[alt]} норма была бы {formatNumber(altNorm.kcal)} ккал и {altNorm.protein} г белка. Это отправная точка, а не жёсткое правило: оценивай по весу за несколько недель, а не по одному взвешиванию. Цель сейчас: «{GOAL_TITLES[draft.goal]}». Норму можно поменять в профиле, а когда изменится вес, я предложу её пересчитать.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.food, borderRadius: radius.xl, gap: space.md, padding: space.lg },
  tiles: { flexDirection: 'row', gap: space.xs },
  tile: { backgroundColor: colors.foodSoft, borderRadius: radius.md, flex: 1, paddingVertical: space.xs, paddingHorizontal: space.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  dot: { borderRadius: radius.full, width: 8, height: 8 },
  how: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: space.md, paddingVertical: space.xs },
  howRow: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', justifyContent: 'space-between', gap: space.sm, paddingVertical: 10 },
});
