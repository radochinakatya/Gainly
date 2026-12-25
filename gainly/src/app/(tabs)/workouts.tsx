import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretRightIcon, CheckIcon, TrendUpIcon, BarbellIcon } from 'phosphor-react-native';
import { GOAL_TITLES } from '../../features/profile/lib/calcNorm';
import { beginWorkout } from '../../features/workouts/begin';
import { loadWorkouts, type WeekCell } from '../../features/workouts/data';
import { activatePlan, blankDay, emptyPlan, getActivePlan, movePlanDate, savePlan, shiftWeekFrom, skipPlanDate } from '../../features/workouts/repo';
import { useSession } from '../../features/workouts/session';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, formatDay, WEEKDAY_SHORT } from '../../shared/lib/dates';
import { plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../shared/ui/Button';
import { EmptyState, ListCard, ListRow, QueryError, ScreenSkeleton } from '../../shared/ui/Blocks/blocks';
import { Screen } from '../../shared/ui/Screen';
import { Text } from '../../shared/ui/Text';

const DAY_TINTS = ['#FFE3C7', '#D7E8FF', '#E9E2FF', '#DDEFD2', '#FFF1C2', '#FFD9EA'];
const short = (title: string) => title.split(/\s+/)[0].slice(0, 6);
const exWord: [string, string, string] = ['упражнение', 'упражнения', 'упражнений'];

const cellLabel = (c: WeekCell) => {
  if (c.done) return 'выполнено';
  if (c.skipped) return 'пропуск';
  if (c.missed) return 'не сделано';
  if (!c.day) return 'отдых';
  return c.day.title;
};

/** 4.1 Тренировки. */
export default function Workouts() {
  const { data, error, reload } = useQuery(() => loadWorkouts());
  const active = useSession((s) => s.session);
  const [picked, setPicked] = useState<WeekCell | null>(null);
  const [daysOpen, setDaysOpen] = useState(false);
  if (error && !data) return <QueryError message={error} onRetry={reload} />;
  if (!data) return <ScreenSkeleton blocks={[48, 150, 80, 100, 160]} />;
  const { plan } = data;

  const addDay = async () => {
    if (!data.plan) return;
    const day = blankDay(`Тренировка ${data.plan.days.length + 1}`);
    await savePlan({ ...data.plan, days: [...data.plan.days, day] });
    router.push({ pathname: '/workouts/day/[id]', params: { id: day.id } });
  };

  const addManual = async () => {
    const p = emptyPlan();
    await activatePlan(p);
    router.push({ pathname: '/workouts/day/[id]', params: { id: p.days[0].id } });
  };

  const patchPlan = async (fn: (p: NonNullable<typeof plan>) => NonNullable<typeof plan>) => {
    const cur = await getActivePlan();
    if (!cur) return;
    await savePlan(fn(cur));
    setPicked(null);
    reload();
  };

  if (!plan) {
    return (
      <Screen contentContainerStyle={{ gap: space.md }}>
        <Text variant="h1">Тренировки</Text>
        <View style={styles.empty}>
          <EmptyState
            icon={BarbellIcon}
            title="Плана пока нет"
            text="Собери план из библиотеки упражнений: выбери дни недели и упражнения. Веса растут сами по правилу прогрессии."
            action={
              <View style={{ gap: space.xs, alignSelf: 'stretch' }}>
                <Button label="Собрать план" size="lg" fullWidth onPress={addManual} />
                <Button label="Свободная тренировка" variant="ghost" fullWidth onPress={() => beginWorkout('free')} />
              </View>
            }
          />
        </View>
      </Screen>
    );
  }

  const n = plan.days.length;
  const minutes = plan.minutes ? ` по ${plan.minutes} мин` : ' в неделю';
  const weekNo = data.weekIndex + 1;
  const deloadNote = data.deload ? 'Эта неделя разгрузочная: веса −20%.' : data.nextDeload ? `Неделя ${data.nextDeload} разгрузочная: веса −20%.` : '';
  const missed = data.missed;

  return (
    <Screen contentContainerStyle={{ gap: space.sm }}>
      <View style={styles.head}>
        <View>
          <Text variant="h1" accessibilityRole="header">
            Тренировки
          </Text>
          <Text variant="bodyS" color="muted" style={{ fontFamily: 'Manrope_500Medium' }}>
            {data.doneThisWeek} из {data.plannedThisWeek} на этой неделе
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/weights')} style={styles.weights}>
          <TrendUpIcon size={16} color={colors.ink} />
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Мои веса
          </Text>
        </Pressable>
      </View>

      {active ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/active')} style={styles.resume}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="trainingInk">
              Тренировка идёт
            </Text>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {active.title}
            </Text>
          </View>
          <Text variant="bodySStrong">Вернуться</Text>
        </Pressable>
      ) : null}

      <View style={styles.planCard}>
        <View style={styles.planTop}>
          <View style={styles.sparkle}>
            <BarbellIcon size={20} color={colors.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="captionStrong" color="accentInk">
              Мой план, неделя {weekNo}
            </Text>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {GOAL_TITLES[plan.goal]}, {n} {plural(n, ['день', 'дня', 'дней'])}
              {minutes}
            </Text>
          </View>
        </View>
        {deloadNote ? (
          <Text variant="caption" color="accentInk">
            {deloadNote}
          </Text>
        ) : null}
        {data.hardStreak >= 2 ? (
          <Text variant="caption" color="accentInk">
            Две тренировки подряд были тяжёлыми: на следующей вес можно не поднимать или сделать разгрузку.
          </Text>
        ) : null}
        <Button label="Добавить день" size="sm" variant="secondary" onPress={addDay} />
      </View>

      {missed?.day ? (
        <View style={styles.missed}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {formatDay(missed.date).split(',')[0]}: {missed.day.title}
          </Text>
          <Text variant="caption" color="inkSoft">
            Этот день плана ещё можно сделать сегодня, сдвинуть неделю или спокойно пропустить.
          </Text>
          <View style={{ gap: space.xs }}>
            <Button
              label="Сделать сегодня"
              size="sm"
              fullWidth
              onPress={async () => {
                await patchPlan((p) => movePlanDate(p, missed.date, data.week.find((c) => c.isToday)!.date));
                await beginWorkout(missed.day!.id);
              }}
            />
            <Button label="Сдвинуть неделю" size="sm" variant="secondary" fullWidth onPress={() => patchPlan((p) => shiftWeekFrom(p, missed.date))} />
            <Button label="Пропустить" size="sm" variant="ghost" fullWidth onPress={() => patchPlan((p) => skipPlanDate(p, missed.date))} />
          </View>
        </View>
      ) : null}

      <View style={styles.week} accessibilityRole="list" accessibilityLabel="Неделя">
        {data.week.map((c) => {
          const rest = !c.day && !c.skipped;
          return (
            <Pressable
              key={c.date}
              accessibilityRole="button"
              accessibilityLabel={`${WEEKDAY_SHORT[c.weekday]}: ${cellLabel(c)}`}
              onPress={() => setPicked(c)}
              style={[styles.cell, c.isToday ? { backgroundColor: colors.ink } : !rest ? { backgroundColor: colors.surface } : null]}
            >
              <Text variant="caption" style={{ color: c.isToday ? colors.navInk : colors.muted }}>
                {WEEKDAY_SHORT[c.weekday]}
              </Text>
              <View style={[styles.mark, { backgroundColor: c.done ? colors.activity : c.missed ? colors.trainingSoft : c.isToday && !rest ? colors.training : colors.line }]}>
                {c.done ? <CheckIcon size={12} color={colors.ink} weight="bold" /> : null}
              </View>
              <Text variant={c.isToday ? 'captionStrong' : 'caption'} style={{ fontFamily: c.isToday ? 'Manrope_700Bold' : undefined, color: c.isToday ? colors.surface : colors.muted }} numberOfLines={1}>
                {c.skipped ? 'пропуск' : c.missed ? 'позже' : rest ? 'отдых' : short(c.day!.title)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {data.today ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${data.today.day.title}${data.today.day.time ? ` в ${data.today.day.time}` : ''}, ${data.today.done ? 'открыть итог' : 'начать'}`}
          onPress={() => (data.today!.done ? router.push({ pathname: '/workouts/done', params: { id: data.today!.done!.id } }) : beginWorkout(data.today!.day.id))}
          style={styles.banner}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" style={{ color: colors.navInk }}>
              {data.today.done ? 'Сегодня выполнена' : `Сегодня${data.today.day.time ? ` в ${data.today.day.time}` : ''}`}
            </Text>
            <Text variant="h2" color="surface">
              {data.today.day.title}
            </Text>
            <Text variant="caption" style={{ color: colors.navInk }}>
              {data.today.day.items.length} {plural(data.today.day.items.length, exWord)}
              {data.today.firstLine ? `, ${data.today.firstLine}` : ''}
            </Text>
          </View>
          <View style={styles.start}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {data.today.done ? 'Итог' : 'Начать'}
            </Text>
          </View>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => beginWorkout('free')} style={styles.banner}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" style={{ color: colors.navInk }}>
              {data.next ? `Следующая: ${data.next.day.title}, ${formatDay(data.next.date).split(',')[0].toLowerCase()}` : 'Сегодня отдых'}
            </Text>
            <Text variant="h3" color="surface">
              Свободная тренировка
            </Text>
          </View>
          <View style={styles.start}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              Начать
            </Text>
          </View>
        </Pressable>
      )}

      {data.today ? <Button label="Свободная тренировка" variant="ghost" fullWidth onPress={() => beginWorkout('free')} /> : null}

      <Pressable accessibilityRole="button" accessibilityLabel={daysOpen ? 'Скрыть дни плана' : 'Показать дни плана'} onPress={() => setDaysOpen((v) => !v)} style={styles.daysToggle}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          Дни плана
        </Text>
        <Text variant="bodyS" color="muted">
          {daysOpen ? 'Скрыть' : `${n} ${plural(n, ['день', 'дня', 'дней'])}`}
        </Text>
      </Pressable>
      {daysOpen ? (
        <ListCard style={{ paddingHorizontal: space.sm }}>
          {plan.days.map((d, i) => (
            <View key={d.id} style={[styles.dayRow, i < plan.days.length - 1 && styles.dayLine]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${d.title}, изменить`} onPress={() => router.push({ pathname: '/workouts/day/[id]', params: { id: d.id } })} style={styles.dayMain}>
                <View style={[styles.num, { backgroundColor: DAY_TINTS[i % DAY_TINTS.length] }]}>
                  <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                    {i + 1}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodySStrong">{d.title}</Text>
                  <Text variant="caption" color="muted">
                    {d.weekdays.length ? d.weekdays.map((w) => WEEKDAY_SHORT[w].toLowerCase()).join(', ') : 'без дня недели'}, {d.items.length} {plural(d.items.length, exWord)}
                  </Text>
                </View>
                <CaretRightIcon size={16} color={colors.muted} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Начать ${d.title}`} onPress={() => beginWorkout(d.id)} style={styles.mini}>
                <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Начать
                </Text>
              </Pressable>
            </View>
          ))}
        </ListCard>
      ) : null}

      {data.history.length ? (
        <View style={{ gap: space.xs }}>
          <View style={styles.head}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              История
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/history')}>
              <Text variant="bodyS" color="muted">
                Все
              </Text>
            </Pressable>
          </View>
          <ListCard style={{ paddingHorizontal: space.sm }}>
            {data.history.slice(0, 4).map((w, i) => (
              <ListRow
                key={w.id}
                divider={i < Math.min(4, data.history.length) - 1}
                title={w.title}
                sub={`${formatDate(w.date)}, ${w.sets.filter((s) => !s.warmup).length} ${plural(w.sets.filter((s) => !s.warmup).length, ['подход', 'подхода', 'подходов'])}${w.feeling === 'hard' ? ', тяжело' : w.feeling === 'easy' ? ', легко' : ''}`}
                right={<CaretRightIcon size={16} color={colors.muted} />}
                onPress={() => router.push({ pathname: '/workouts/done', params: { id: w.id } })}
              />
            ))}
          </ListCard>
        </View>
      ) : null}

      <BottomSheet visible={!!picked} onClose={() => setPicked(null)} title={picked ? formatDay(picked.date) : undefined}>
        {picked ? (
          <>
            <Text variant="bodyS" color="muted">
              {picked.done ? 'Тренировка в этот день уже есть.' : picked.skipped ? 'День отмечен как пропуск.' : picked.day ? picked.day.title : 'По плану отдых.'}
            </Text>
            {picked.workout ? <Button label="Открыть итог" size="lg" fullWidth onPress={() => { setPicked(null); router.push({ pathname: '/workouts/done', params: { id: picked.workout!.id } }); }} /> : null}
            {picked.day && !picked.done ? (
              <Button
                label={picked.isToday ? 'Начать' : 'Сделать сегодня'}
                size="lg"
                fullWidth
                onPress={async () => {
                  const dayId = picked.day!.id;
                  if (!picked.isToday) await patchPlan((p) => movePlanDate(p, picked.date, data.week.find((c) => c.isToday)!.date));
                  else setPicked(null);
                  await beginWorkout(dayId);
                }}
              />
            ) : null}
            {picked.day && picked.missed ? <Button label="Сдвинуть неделю" variant="secondary" fullWidth onPress={() => patchPlan((p) => shiftWeekFrom(p, picked.date))} /> : null}
            {picked.day && !picked.done && !picked.skipped ? <Button label="Пропустить" variant="ghost" fullWidth onPress={() => patchPlan((p) => skipPlanDate(p, picked.date))} /> : null}
            {!picked.day && !picked.done ? <Button label="Свободная тренировка" variant="secondary" fullWidth onPress={() => { setPicked(null); void beginWorkout('free'); }} /> : null}
            {picked.day ? (
              <Button
                label="Изменить день плана"
                variant="ghost"
                fullWidth
                onPress={() => {
                  setPicked(null);
                  router.push({ pathname: '/workouts/day/[id]', params: { id: picked.day!.id } });
                }}
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weights: { backgroundColor: colors.surface, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14 },
  resume: { backgroundColor: colors.trainingSoft, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, paddingHorizontal: space.md },
  planCard: { backgroundColor: colors.accentSoft, borderRadius: radius.xl, gap: space.sm, alignItems: 'flex-start', padding: space.md },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' },
  sparkle: { backgroundColor: colors.accent, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  missed: { backgroundColor: colors.trainingSoft, borderRadius: radius.xl, gap: space.xs, padding: space.md },
  week: { flexDirection: 'row', gap: space.xxs },
  cell: { borderRadius: radius.md, flex: 1, alignItems: 'center', gap: space.xxs, paddingVertical: space.xs },
  mark: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 24, height: 24 },
  banner: { backgroundColor: colors.nav, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  start: { backgroundColor: colors.training, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 48, paddingHorizontal: space.md },
  num: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
  mini: { backgroundColor: colors.trainingSoft, borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 10 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 10 },
  dayLine: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  dayMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  daysToggle: { backgroundColor: colors.surface, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: space.md },
});
