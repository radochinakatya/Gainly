import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretDownIcon, SparkleIcon } from 'phosphor-react-native';
import { cancelPlanRequest, usePlanDraft } from '../draft';
import { exerciseHistory, nextWeight } from '../../../features/workouts/lib/training';
import { activatePlan, finishedWorkouts, listExercises, saveExercises } from '../../../features/workouts/repo';
import { GOAL_TITLES } from '../../../features/profile/lib/calcNorm';
import { useQuery } from '../../../shared/hooks/useQuery';
import { WEEKDAY_SHORT , addDays, today } from '../../../shared/lib/dates';
import { plural } from '../../../shared/lib/format';
import type { Exercise, PlanDay, PlanExercise } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

const TINTS = ['#FFE3C7', '#D7E8FF', '#E9E2FF', '#DDEFD2', '#FFF1C2', '#FFD9EA'];
const kg = (n: number) => String(n).replace('.', ',');
const reps = (i: PlanExercise) => (i.repsMin === i.repsMax ? `${i.repsMin}` : `${i.repsMin}–${i.repsMax}`);

/** 4.3 План от ИИ: результат. Принять, пересобрать или править вручную. */
export default function AiPlanResult() {
  const { status, plan, created, error, source, generate, reset } = usePlanDraft();
  const { data: lib } = useQuery(async () => ({ ex: await listExercises(), ws: await finishedWorkouts(addDays(today(), -56)) }));
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toast = useToast((s) => s.show);

  useEffect(() => () => cancelPlanRequest(), []);

  const exercises: Exercise[] = [...(lib?.ex ?? []), ...created];
  const byId = new Map(exercises.map((e) => [e.id, e]));

  /** Что показать под названием и справа: «было 50 × 8» / «новое» и вес, с которого начнём. */
  const describe = (it: PlanExercise) => {
    const e = byId.get(it.exerciseId);
    if (!e) return { name: '—', note: '', weight: '' };
    const h = exerciseHistory(lib?.ws ?? [], e.id).at(-1);
    const isNew = created.some((c) => c.id === e.id);
    let weight = it.startWeight ?? 0;
    let note = it.note ?? '';
    if (h) {
      const n = nextWeight({ last: h.sets, targetSets: it.sets, repsMax: it.repsMax, step: e.weightStep });
      weight = n.weight;
      if (!note) note = `было ${kg(h.weight)} × ${Math.max(...h.sets.filter((s) => s.weight === h.weight).map((s) => s.reps))}${n.bumped ? ', все подходы закрыты' : ''}`;
    } else if (!note) note = isNew ? 'новое, стартовый вес' : 'ещё не делала';
    return { name: e.name, note, weight: e.equipment === 'bodyweight' ? 'свой вес' : weight ? `${kg(weight)} кг` : '' };
  };

  const accept = async (then: 'list' | 'edit') => {
    if (!plan) return;
    await saveExercises(created);
    await activatePlan(plan);
    reset();
    toast({ message: 'План принят', tone: 'success', sub: 'Он на вкладке «Зал»' });
    if (then === 'edit') {
      router.dismissTo('/workouts');
      router.push({ pathname: '/workouts/day/[id]', params: { id: plan.days[0].id } });
    } else router.dismissTo('/workouts');
  };

  const total = plan?.days.reduce((t, d) => t + d.items.length, 0) ?? 0;
  const wd = plan ? [...new Set(plan.days.flatMap((d) => d.weekdays))].sort().map((w) => WEEKDAY_SHORT[w].toLowerCase()).join(', ') : '';

  return (
    <Page
      gap={space.sm}
      header={<Header title="Твой план" />}
      bottom={
        status === 'done' && plan ? (
          <>
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              <Button label="Пересобрать" variant="secondary" onPress={() => generate({ local: source === 'local' })} style={{ flex: 1 }} />
              <Button label="Изменить вручную" variant="secondary" onPress={() => accept('edit')} style={{ flex: 1 }} />
            </View>
            <Button label="Принять план" size="lg" fullWidth onPress={() => accept('list')} />
          </>
        ) : status === 'error' ? (
          <>
            <Button label="Повторить" variant="secondary" fullWidth onPress={() => generate()} />
            <Button label="Собрать по шаблону без ИИ" size="lg" fullWidth onPress={() => generate({ local: true })} />
          </>
        ) : null
      }
    >
      {status === 'loading' || status === 'idle' ? (
        <>
          <View style={styles.loading} accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
            <SparkleIcon size={28} color={colors.ink} />
            <Text variant="h3">Qwen составляет план</Text>
            <Text variant="bodyS" color="accentInk">
              Учитываю цель, расписание и твои веса за 8 недель. Обычно 10–20 секунд.
            </Text>
          </View>
          {[88, 64, 64, 64].map((h, i) => (
            <View key={i} style={{ backgroundColor: colors.line, borderRadius: radius.lg, height: h }} />
          ))}
          <Button label="Отмена" variant="ghost" onPress={() => { cancelPlanRequest(); reset(); router.back(); }} style={{ alignSelf: 'center' }} />
        </>
      ) : null}

      {status === 'error' ? (
        <View style={[styles.loading, { backgroundColor: colors.warningSoft }]} accessibilityRole="alert">
          <Text variant="h3">Не получилось собрать план</Text>
          <Text variant="bodyS">{error}</Text>
        </View>
      ) : null}

      {status === 'done' && plan ? (
        <>
          <View style={styles.overview} accessibilityLabel="Обзор плана">
            <View>
              <Text variant="captionStrong" color="accentInk">
                {GOAL_TITLES[plan.goal]}, {plan.weeks} недель{source === 'local' ? ', по шаблону' : ''}
              </Text>
              <Text variant="h2">{plan.days.map((d) => d.title).slice(0, 3).join(', ')}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              {[
                [`${plan.days.length} ${plural(plan.days.length, ['день', 'дня', 'дней'])}`, wd],
                [plan.minutes ? `≈ ${plan.minutes} мин` : '—', 'тренировка'],
                [String(total), plural(total, ['упражнение', 'упражнения', 'упражнений'])],
              ].map(([v, l]) => (
                <View key={l} style={styles.stat}>
                  <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                    {v}
                  </Text>
                  <Text variant="caption" color="muted" numberOfLines={1}>
                    {l}
                  </Text>
                </View>
              ))}
            </View>
            {plan.rationale ? (
              <Text variant="bodyS" color="accentInk">
                <Text variant="bodySStrong" color="ink">
                  Почему так:{' '}
                </Text>
                {plan.rationale}
              </Text>
            ) : null}
          </View>

          {plan.days.map((d: PlanDay, i) => {
            const isOpen = open[d.id] ?? i === 0;
            return (
              <View key={d.id} style={styles.day} accessibilityLabel={d.title}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen((o) => ({ ...o, [d.id]: !isOpen }))} style={styles.dayHead}>
                  <View style={[styles.num, { backgroundColor: TINTS[i % TINTS.length] }]}>
                    <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      {i + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      {d.title}
                    </Text>
                    <Text variant="caption" color="muted">
                      {d.weekdays.map((w) => WEEKDAY_SHORT[w].toLowerCase()).join(', ')}, {d.items.length} {plural(d.items.length, ['упражнение', 'упражнения', 'упражнений'])}
                    </Text>
                  </View>
                  <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                    <CaretDownIcon size={18} color={colors.muted} />
                  </View>
                </Pressable>
                {isOpen
                  ? d.items.map((it) => {
                      const x = describe(it);
                      return (
                        <View key={it.exerciseId} style={styles.ex}>
                          <View style={{ flex: 1 }}>
                            <Text variant="bodySStrong">{x.name}</Text>
                            <Text variant="caption" color="muted">
                              {x.note}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                              {it.sets} × {reps(it)}
                            </Text>
                            <Text variant="caption" color="muted">
                              {x.weight}
                            </Text>
                          </View>
                        </View>
                      );
                    })
                  : null}
              </View>
            );
          })}

          <View style={styles.growth}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              Как растут веса
            </Text>
            <Text variant="caption" color="trainingInk">
              Закрыла все подходы на верхней границе повторов: +2,5 кг на штанге, +1 кг на гантелях.{' '}
              {plan.deloadWeeks.length ? `${plan.deloadWeeks.length > 1 ? 'Недели' : 'Неделя'} ${plan.deloadWeeks.join(' и ')} ${plan.deloadWeeks.length > 1 ? 'разгрузочные' : 'разгрузочная'}, веса −20%.` : ''}
            </Text>
          </View>
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  loading: { backgroundColor: colors.accentSoft, borderRadius: radius.xl, gap: space.xs, alignItems: 'flex-start', padding: space.lg },
  overview: { backgroundColor: colors.accentSoft, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  stat: { backgroundColor: colors.surface, borderRadius: radius.sm, flex: 1, alignItems: 'center', padding: space.xs },
  day: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.sm },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  num: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
  ex: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  growth: { backgroundColor: colors.trainingSoft, borderRadius: radius.lg, gap: space.xxs, paddingVertical: space.sm, paddingHorizontal: space.md },
});
