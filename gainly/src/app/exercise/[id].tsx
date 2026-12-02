import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { buildExerciseData } from '../../features/workouts/data';
import { e1rmLabel } from '../../features/workouts/lib/training';
import { finishedWorkouts, getActivePlan, getExercise } from '../../features/workouts/repo';
import { MUSCLE_LABEL } from '../../shared/db/seed/exercises';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, formatDateShort } from '../../shared/lib/dates';
import { formatSigned, plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { EmptyState } from '../../shared/ui/Blocks/blocks';
import { LineChart } from '../../shared/ui/Charts/charts';
import { Segmented } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

const kg = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Как назвать период роста: «За 2 месяца», «За 3 недели». */
function periodLabel(days: number) {
  if (days >= 45) {
    const m = Math.round(days / 30);
    return `За ${m} ${plural(m, ['месяц', 'месяца', 'месяцев'])}`;
  }
  const w = Math.max(1, Math.round(days / 7));
  return `За ${w} ${plural(w, ['неделю', 'недели', 'недель'])}`;
}

/** 4.8 Упражнение: история весов. */
export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useQuery(async () => {
    const [ex, workouts, plan] = await Promise.all([getExercise(id), finishedWorkouts(), getActivePlan()]);
    return ex ? buildExerciseData(ex, workouts, plan) : null;
  }, [id]);
  const [mode, setMode] = useState<'w' | 'r'>('w');
  if (!data) return <Page header={<Header />}>{null}</Page>;
  const { exercise: ex, history } = data;
  const values = history.map((h) => (mode === 'w' ? h.weight : Math.floor(h.best1rm)));
  const first = history[0];
  const last = history.at(-1);

  return (
    <Page header={<Header title={ex.name} subtitle={MUSCLE_LABEL[ex.muscle].toLowerCase()} />}>
      {history.length === 0 ? (
        <EmptyState title="Истории пока нет" text="Выполни упражнение на тренировке, и здесь появятся веса, график и подсказка про следующий шаг." />
      ) : (
        <>
          <View style={styles.tiles}>
            <View style={[styles.tile, { backgroundColor: colors.trainingSoft }]}>
              <Text variant="caption" color="trainingInk">
                Лучший вес
              </Text>
              <Text variant="h2">{kg(data.bestWeight)} кг</Text>
            </View>
            <View style={styles.tile}>
              <Text variant="caption" color="muted">
                Максимум на 1 раз
              </Text>
              <Text variant="h2">≈ {e1rmLabel(data.best1rm)} кг</Text>
            </View>
            <View style={styles.tile}>
              <Text variant="caption" color="muted">
                {data.growthDays ? periodLabel(data.growthDays) : 'Рост'}
              </Text>
              <Text variant="h2">{data.growthDays ? `${formatSigned(data.growth, 2).replace(',0', '')} кг` : '—'}</Text>
            </View>
          </View>

          <View style={styles.chart}>
            <Segmented
              label="Что показать"
              tone="bg"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'w', label: 'Рабочий вес' },
                { value: 'r', label: 'Максимум на 1 раз' },
              ]}
            />
            <LineChart values={values} from={first ? formatDateShort(first.date) : undefined} to={last ? formatDateShort(last.date) : undefined} label={`${mode === 'w' ? 'Рабочий вес' : 'Максимум на 1 раз'} за ${history.length} ${plural(history.length, ['тренировку', 'тренировки', 'тренировок'])}`} niceStep={ex.weightStep >= 2.5 ? 10 : 5} />
          </View>

          {data.next ? (
            <View style={styles.next}>
              <Text variant="bodyS">
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Следующий шаг:{' '}
                </Text>
                {data.next}
              </Text>
            </View>
          ) : null}

          <View style={styles.list} accessibilityLabel="История">
            {[...history].reverse().slice(0, 30).map((h, i) => (
              <View key={h.workoutId} style={[styles.rowH, i > 0 && styles.line]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {formatDate(h.date)}
                </Text>
                <Text variant="bodyS" color="muted" style={{ textAlign: 'right', flex: 1 }}>
                  {h.sets.map((s) => `${kg(s.weight)} × ${s.reps}`).join(' · ')}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: space.xs },
  tile: { backgroundColor: colors.surface, borderRadius: radius.md, flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: space.sm },
  chart: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  next: { backgroundColor: colors.successSoft, borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.md },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.md },
  rowH: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
});
