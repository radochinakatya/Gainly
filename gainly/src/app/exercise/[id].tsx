import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StarIcon } from 'phosphor-react-native';
import { isPinned, pinIds, togglePin } from '../../features/nutrition/pins';
import { buildExerciseData } from '../../features/workouts/data';
import { e1rmLabel, formatSet, trackOf } from '../../features/workouts/lib/training';
import { finishedWorkouts, getActivePlan, getExercise, logWorkingSet } from '../../features/workouts/repo';
import { MUSCLE_LABEL } from '../../shared/db/seed/exercises';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, formatDateShort } from '../../shared/lib/dates';
import { formatSigned, plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../shared/ui/Button';
import { EmptyState } from '../../shared/ui/Blocks/blocks';
import { LineChart } from '../../shared/ui/Charts/charts';
import { NumberInline } from '../../shared/ui/fields/NumberInline';
import { RoundButton, StepButton, Segmented } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const kg = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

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
  const { data, reload } = useQuery(async () => {
    const [ex, workouts, plan] = await Promise.all([getExercise(id), finishedWorkouts(), getActivePlan()]);
    return ex ? buildExerciseData(ex, workouts, plan) : null;
  }, [id]);
  const { data: pins } = useQuery(pinIds);
  const [mode, setMode] = useState<'w' | 'r'>('w');
  const [log, setLog] = useState(false);
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(8);
  const toast = useToast((s) => s.show);
  if (!data) return <Page header={<Header />}>{null}</Page>;
  const { exercise: ex, history } = data;
  const track = trackOf(ex);
  const values = history.map((h) => (mode === 'w' ? (track === 'load' ? h.weight : Math.max(...h.sets.map((s) => s.reps))) : Math.floor(h.best1rm)));
  const first = history[0];
  const last = history.at(-1);

  const openLog = () => {
    setWeight(track === 'load' ? data.bestWeight : 0);
    setReps(data.bestReps || (track === 'time' ? 30 : 8));
    setLog(true);
  };

  const saveLog = async () => {
    await logWorkingSet(ex, track === 'load' ? weight : 0, reps);
    setLog(false);
    toast({ message: 'Рабочий подход записан', tone: 'success' });
    reload();
  };

  return (
    <Page
      header={
        <Header
          title={ex.name}
          subtitle={MUSCLE_LABEL[ex.muscle].toLowerCase()}
          right={<RoundButton icon={StarIcon} label={isPinned(pins ?? [], 'exercise', ex.id) ? 'Открепить упражнение' : 'Закрепить упражнение'} color={isPinned(pins ?? [], 'exercise', ex.id) ? '#E0A100' : colors.ink} onPress={() => togglePin('exercise', ex.id)} />}
        />
      }
    >
      {history.length === 0 ? (
        <EmptyState title="Истории пока нет" text="Выполни упражнение на тренировке или запиши рабочий подход вручную." action={<Button label="Записать подход" onPress={openLog} />} />
      ) : (
        <>
          <View style={styles.tiles}>
            <View style={[styles.tile, { backgroundColor: colors.trainingSoft }]}>
              <Text variant="caption" color="trainingInk">
                {track === 'load' ? 'Лучший вес' : track === 'time' ? 'Лучшее время' : 'Лучшие повторы'}
              </Text>
              <Text variant="h2">{track === 'load' ? `${kg(data.bestWeight)} кг` : `${data.bestReps} ${track === 'time' ? 'сек' : 'повт.'}`}</Text>
            </View>
            {track === 'load' ? (
              <View style={styles.tile}>
                <Text variant="caption" color="muted">
                  Максимум на 1 раз
                </Text>
                <Text variant="h2">≈ {e1rmLabel(data.best1rm)} кг</Text>
              </View>
            ) : null}
            <View style={styles.tile}>
              <Text variant="caption" color="muted">
                {data.growthDays ? periodLabel(data.growthDays) : 'Рост'}
              </Text>
              <Text variant="h2">{data.growthDays ? `${formatSigned(data.growth, 2).replace(',0', '')} ${track === 'load' ? 'кг' : track === 'time' ? 'сек' : 'повт.'}` : '—'}</Text>
            </View>
          </View>

          <View style={styles.chart}>
            {track === 'load' ? (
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
            ) : null}
            <LineChart values={values} from={first ? formatDateShort(first.date) : undefined} to={last ? formatDateShort(last.date) : undefined} label={`${track === 'load' ? (mode === 'w' ? 'Рабочий вес' : 'Максимум на 1 раз') : track === 'time' ? 'Время' : 'Повторы'} за ${history.length} ${plural(history.length, ['тренировку', 'тренировки', 'тренировок'])}`} niceStep={track === 'load' ? (ex.weightStep >= 2.5 ? 10 : 5) : 5} />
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

          <Button label="Записать рабочий подход" variant="secondary" fullWidth onPress={openLog} />

          <View style={styles.list} accessibilityLabel="История">
            {[...history].reverse().slice(0, 30).map((h, i) => (
              <View key={h.workoutId} style={[styles.rowH, i > 0 && styles.line]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {formatDate(h.date)}
                </Text>
                <Text variant="bodyS" color="muted" style={{ textAlign: 'right', flex: 1 }}>
                  {h.sets.map((s) => formatSet(s, track)).join(' · ')}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      <BottomSheet visible={log} onClose={() => setLog(false)} title="Записать подход">
        {track === 'load' ? (
          <View style={styles.counter}>
            <Text variant="bodySStrong" style={{ flex: 1 }}>
              Вес, кг
            </Text>
            <StepButton kind="minus" size={40} label="Меньше вес" onPress={() => setWeight((w) => Math.max(0, w - (ex.weightStep || 2.5)))} bg={colors.surface} />
            <NumberInline label="Вес, кг" width={72} value={weight} onValue={setWeight} />
            <StepButton kind="plus" size={40} label="Больше вес" onPress={() => setWeight((w) => w + (ex.weightStep || 2.5))} bg={colors.surface} />
          </View>
        ) : null}
        <View style={styles.counter}>
          <Text variant="bodySStrong" style={{ flex: 1 }}>
            {track === 'time' ? 'Секунды' : 'Повторы'}
          </Text>
          <StepButton kind="minus" size={40} label="Меньше" onPress={() => setReps((r) => Math.max(1, r - (track === 'time' ? 5 : 1)))} bg={colors.surface} />
          <NumberInline label={track === 'time' ? 'Секунды' : 'Повторы'} width={72} min={1} integer value={reps} onValue={setReps} />
          <StepButton kind="plus" size={40} label="Больше" onPress={() => setReps((r) => r + (track === 'time' ? 5 : 1))} bg={colors.surface} />
        </View>
        <Button label="Сохранить" size="lg" fullWidth onPress={saveLog} />
      </BottomSheet>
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
  counter: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.md },
});
