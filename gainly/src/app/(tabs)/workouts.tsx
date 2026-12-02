import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretRightIcon, CheckIcon, TrendUpIcon , BarbellIcon } from 'phosphor-react-native';
import { GOAL_TITLES } from '../../features/profile/lib/calcNorm';
import { beginWorkout } from '../../features/workouts/begin';
import { loadWorkouts } from '../../features/workouts/data';
import { activatePlan, blankDay, emptyPlan, savePlan } from '../../features/workouts/repo';
import { useSession } from '../../features/workouts/session';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDay, WEEKDAY_SHORT } from '../../shared/lib/dates';
import { plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { EmptyState, ListCard, ListRow, ScreenSkeleton, SegmentBar } from '../../shared/ui/Blocks/blocks';
import { Screen } from '../../shared/ui/Screen';
import { Text } from '../../shared/ui/Text';

const DAY_TINTS = ['#FFE3C7', '#D7E8FF', '#E9E2FF', '#DDEFD2', '#FFF1C2', '#FFD9EA'];
const short = (title: string) => title.split(/\s+/)[0].slice(0, 6);
const exWord: [string, string, string] = ['упражнение', 'упражнения', 'упражнений'];

/** 4.1 Тренировки. */
export default function Workouts() {
  const { data } = useQuery(() => loadWorkouts());
  const active = useSession((s) => s.session);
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
                <Button label="Свободная тренировка" variant="ghost" fullWidth onPress={() => beginWorkout()} />
              </View>
            }
          />
        </View>
      </Screen>
    );
  }

  const n = plan.days.length;
  const minutes = plan.minutes ? ` по ${plan.minutes} мин` : ' в неделю';
  const weekNo = Math.min(plan.weeks, data.weekIndex + 1);
  const deloadNote = data.deload ? 'Эта неделя разгрузочная: веса −20%.' : data.nextDeload ? `Неделя ${data.nextDeload} разгрузочная: веса −20%.` : '';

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
              Мой план, неделя {weekNo} из {plan.weeks}
            </Text>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {GOAL_TITLES[plan.goal]}, {n} {plural(n, ['день', 'дня', 'дней'])}{minutes}
            </Text>
          </View>
        </View>
        <SegmentBar total={plan.weeks} filled={Math.min(plan.weeks, data.weekIndex)} current={data.weekIndex} label={`Прогресс плана: ${data.weekIndex} недель из ${plan.weeks} пройдено`} />
        {deloadNote ? (
          <Text variant="caption" color="accentInk">
            {deloadNote}
          </Text>
        ) : null}
        <Button label="Добавить день" size="sm" variant="secondary" onPress={addDay} />
      </View>

      <View style={styles.week} accessibilityRole="list" accessibilityLabel="Неделя">
        {data.week.map((c) => {
          const rest = !c.day;
          return (
            <View key={c.date} style={[styles.cell, c.isToday ? { backgroundColor: colors.ink } : !rest ? { backgroundColor: colors.surface } : null]} accessibilityLabel={`${WEEKDAY_SHORT[c.weekday]}: ${c.done ? 'выполнено' : rest ? 'отдых' : c.day!.title}`}>
              <Text variant="caption" style={{ color: c.isToday ? colors.navInk : colors.muted }}>
                {WEEKDAY_SHORT[c.weekday]}
              </Text>
              <View style={[styles.mark, { backgroundColor: c.done ? colors.activity : c.isToday && !rest ? colors.training : colors.line }]}>{c.done ? <CheckIcon size={12} color={colors.ink} weight="bold" /> : null}</View>
              <Text variant={c.isToday ? 'captionStrong' : 'caption'} style={{ fontFamily: c.isToday ? 'Manrope_700Bold' : undefined, color: c.isToday ? colors.surface : colors.muted }} numberOfLines={1}>
                {rest ? 'отдых' : short(c.day!.title)}
              </Text>
            </View>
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
        <Pressable accessibilityRole="button" onPress={() => beginWorkout()} style={styles.banner}>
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

      <ListCard style={{ paddingHorizontal: space.sm }}>
        {plan.days.map((d, i) => (
          <ListRow
            key={d.id}
            divider={i < plan.days.length - 1}
            title={d.title}
            sub={`${d.weekdays.length ? d.weekdays.map((w) => WEEKDAY_SHORT[w].toLowerCase()).join(', ') : 'без дня недели'}, ${d.items.length} ${plural(d.items.length, exWord)}`}
            left={
              <View style={[styles.num, { backgroundColor: DAY_TINTS[i % DAY_TINTS.length] }]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {i + 1}
                </Text>
              </View>
            }
            right={<CaretRightIcon size={16} color={colors.muted} />}
            onPress={() => router.push({ pathname: '/workouts/day/[id]', params: { id: d.id } })}
          />
        ))}
      </ListCard>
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
  week: { flexDirection: 'row', gap: space.xxs },
  cell: { borderRadius: radius.md, flex: 1, alignItems: 'center', gap: space.xxs, paddingVertical: space.xs },
  mark: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 24, height: 24 },
  banner: { backgroundColor: colors.nav, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  start: { backgroundColor: colors.training, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 48, paddingHorizontal: space.md },
  num: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
});
