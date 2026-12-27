import { router } from 'expo-router';
import { useEffect } from 'react';
import { NormShiftCard } from '../../features/profile/components/NormShiftCard';
import { askAboutStepsOnce } from '../../features/steps/connect';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretDownIcon, FireIcon, UserIcon } from 'phosphor-react-native';
import { KcalCard } from '../../features/today/components/KcalCard';
import { StepsTile, WaterTile, WeightTile } from '../../features/today/components/Tiles';
import { WorkoutBanner } from '../../features/today/components/WorkoutBanner';
import { shouldRemindBackup } from '../../features/data/backupReminder';
import { loadToday } from '../../features/today/data';
import { beginWorkout } from '../../features/workouts/begin';
import { WATER_ID } from '../../features/habits/lib/habits';
import { addValue } from '../../features/habits/repo';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDay, today } from '../../shared/lib/dates';
import { colors, radius, space } from '../../shared/theme/tokens';
import { QueryError, ScreenSkeleton } from '../../shared/ui/Blocks/blocks';
import { Screen } from '../../shared/ui/Screen';
import { Text } from '../../shared/ui/Text';
import { plural } from '../../shared/lib/format';

/** 2.1 Сегодня («Мой день»). */
export default function Today() {
  const key = today();
  const { data, error, reload } = useQuery(() => loadToday(key), [key]);
  const { data: remindBackup } = useQuery(() => shouldRemindBackup({ updateLaunch: false }));
  useEffect(() => {
    void askAboutStepsOnce();
  }, []);
  if (error && !data) return <QueryError message={error} onRetry={reload} />;
  if (!data) return <ScreenSkeleton />;

  const w = data.workout;
  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="h1" accessibilityRole="header">
            Мой день
          </Text>
          <Pressable onPress={() => router.navigate('/food')} accessibilityRole="button" accessibilityLabel={`${formatDay()}, открыть дневник`} style={styles.date}>
            <Text variant="bodyS" color="muted" style={{ fontFamily: 'Manrope_500Medium' }}>
              {formatDay()}
            </Text>
            <CaretDownIcon size={16} color={colors.muted} />
          </Pressable>
        </View>
        <Pressable onPress={() => router.push('/habits')} accessibilityRole="button" accessibilityLabel={`Серия ${data.streak} ${plural(data.streak, ['день', 'дня', 'дней'])}`} style={[styles.pill, styles.streak]}>
          <FireIcon size={18} color={colors.streak} />
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {data.streak}
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Профиль и настройки" style={styles.avatar}>
          <UserIcon size={24} color={colors.ink} />
        </Pressable>
      </View>

      <NormShiftCard />

      {remindBackup ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Сохранить резервную копию" onPress={() => router.push('/settings/data')} style={styles.backup}>
          <Text variant="bodySStrong">Сохрани копию данных</Text>
          <Text variant="caption" color="muted">
            Дневник заметно вырос, а данные хранятся только на телефоне
          </Text>
        </Pressable>
      ) : null}

      <KcalCard
        norm={data.norm}
        eaten={data.eaten}
        hint={data.hint?.text}
        onPress={() => router.navigate('/food')}
        onHintPress={() => router.push({ pathname: '/food/search', params: { meal: data.meal } })}
      />

      <View style={styles.row}>
        <StepsTile data={data} todayKey={key} onPress={() => router.push('/habits')} />
        <View style={[styles.flex, { gap: space.sm }]}>
          <WaterTile water={data.water} goal={data.waterGoal} onAdd={() => addValue(WATER_ID, 250, key, 4000)} onRemove={() => addValue(WATER_ID, -250, key)} />
          <WeightTile weight={data.weight} delta={data.weightDelta} onPress={() => router.push('/measure')} />
        </View>
      </View>

      {w ? (
        <WorkoutBanner
          done={w.doneToday}
          caption={w.doneToday ? 'Сегодня выполнена' : `Сегодня${w.time ? ` в ${w.time}` : ''}, ${w.count} ${plural(w.count, ['упражнение', 'упражнения', 'упражнений'])}`}
          title={w.title}
          onPress={() => (w.doneToday && w.workoutId ? router.push({ pathname: '/workouts/done', params: { id: w.workoutId } }) : beginWorkout(w.planDayId))}
        />
      ) : (
        <WorkoutBanner caption="Сегодня без плана" title="Начать свободную тренировку" onPress={() => beginWorkout('free')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingBottom: space.xxs },
  date: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, minHeight: 28 },
  row: { flexDirection: 'row', gap: space.sm },
  pill: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.xxs, height: 40 },
  streak: { backgroundColor: colors.surface, paddingHorizontal: space.sm },
  avatar: { backgroundColor: colors.food, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 48, height: 48 },
  backup: { backgroundColor: colors.surface, borderRadius: radius.lg, gap: 2, paddingVertical: space.sm, paddingHorizontal: space.md },
});
