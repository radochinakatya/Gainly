import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { CaretRightIcon, CheckIcon, ExportIcon } from 'phosphor-react-native';
import { workoutShareText } from '../../features/share/shareText';
import { detectRecords, tonnage } from '../../features/workouts/lib/training';
import { finishedWorkouts, getActivePlan, getWorkout, listExercises, nextDay, saveWorkout } from '../../features/workouts/repo';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, timeOf, weekdayIndex } from '../../shared/lib/dates';
import { formatNumber, plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Chip, RoundButton } from '../../shared/ui/controls/controls';
import { Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

type Feeling = 'easy' | 'ok' | 'hard';
const kg = (n: number) => String(n).replace('.', ',');
const WEEKDAY_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const WEEKDAY_LAST = ['в прошлый понедельник', 'в прошлый вторник', 'в прошлую среду', 'в прошлый четверг', 'в прошлую пятницу', 'в прошлую субботу', 'в прошлое воскресенье'];

/** 4.7 Тренировка завершена: итог, рекорды, самочувствие. */
export default function WorkoutDone() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useQuery(async () => ({ w: await getWorkout(id), all: await finishedWorkouts(), ex: await listExercises(), plan: await getActivePlan() }), [id]);
  const [feelingOv, setFeeling] = useState<Feeling | undefined>();
  const [noteOv, setNote] = useState<string | undefined>();
  const feeling = feelingOv ?? data?.w?.feeling ?? 'ok';
  const note = noteOv ?? data?.w?.note ?? '';
  const stats = useMemo(() => {
    if (!data?.w) return null;
    const { w, all, ex } = data;
    const before = all.filter((x) => x.id !== w.id && x.startedAt < w.startedAt);
    const records = detectRecords(before, w.sets);
    const minutes = w.finishedAt ? Math.max(1, Math.round((new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60_000)) : 0;
    const ton = tonnage(w.sets.filter((s) => !s.warmup));
    // finishedWorkouts отдаёт новые сверху: первая подходящая и есть прошлая такая же тренировка
    const prevSame = before.find((x) => (w.planDayId ? x.planDayId === w.planDayId : x.title === w.title));
    const prevTon = prevSame ? tonnage(prevSame.sets) : 0;
    const diff = prevTon > 0 ? Math.round(((ton - prevTon) / prevTon) * 100) : null;
    return { records, minutes, ton, diff, prevSame, name: (id: string) => ex.find((e) => e.id === id)?.name ?? 'Упражнение' };
  }, [data]);

  if (!data?.w || !stats) return <Page header={null}>{null}</Page>;
  const { w, plan } = data;
  const nxt = plan ? nextDay(plan, w.date) : undefined;

  const done = async () => {
    await saveWorkout({ ...w, feeling, note: note.trim() || undefined });
    router.replace('/');
  };

  return (
    <Page
      gap={space.sm}
      header={
        <View style={styles.hero}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={styles.tick}>
            <CheckIcon size={24} color={colors.training} weight="bold" />
          </View>
          <RoundButton
            icon={ExportIcon}
            label="Поделиться итогом"
            onPress={() => void Share.share({ message: workoutShareText(w, { minutes: stats.minutes, tonnage: stats.ton, records: stats.records.length }) })}
          />
          </View>
          <Text variant="h1" accessibilityRole="header">
            Тренировка завершена
          </Text>
          <Text variant="bodyS" color="trainingInk">
            {w.title}, {formatDate(w.date)}, {timeOf(w.startedAt)}
            {w.finishedAt ? `–${timeOf(w.finishedAt)}` : ''}
          </Text>
        </View>
      }
      bottom={<Button label="Готово" size="lg" fullWidth onPress={done} />}
    >
      <View style={styles.stats}>
        {[
          [String(stats.minutes), 'минут'],
          [`${formatNumber(Math.round(stats.ton / 100) / 10, 1)} т`, 'тоннаж'],
          [String(w.sets.filter((s) => !s.warmup).length), plural(w.sets.filter((s) => !s.warmup).length, ['подход', 'подхода', 'подходов'])],
        ].map(([v, l]) => (
          <View key={l} style={styles.stat}>
            <Text variant="h3">{v}</Text>
            <Text variant="caption" color="muted">
              {l}
            </Text>
          </View>
        ))}
        <View style={[styles.stat, { backgroundColor: colors.successSoft }]}>
          <Text variant="h3">{stats.records.length}</Text>
          <Text variant="caption" color="activityInk">
            {plural(stats.records.length, ['рекорд', 'рекорда', 'рекордов'])}
          </Text>
        </View>
      </View>

      {stats.records.length > 0 || stats.diff != null ? (
        <View style={styles.card} accessibilityLabel="Рекорды">
          {stats.records.map((r, i) => (
            <Pressable key={`${r.exerciseId}-${r.kind}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: r.exerciseId } })} style={[styles.rec, i > 0 && styles.line]}>
              <View style={[styles.dot, { backgroundColor: '#5FAE3B' }]} />
              <View style={{ flex: 1 }}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {stats.name(r.exerciseId)}: {kg(r.weight)} кг × {r.reps}
                </Text>
                <Text variant="caption" color="muted">
                  {r.kind === 'weight' ? `рекорд веса, на ${kg(r.delta)} кг больше` : 'рекорд повторов на этом весе'}
                </Text>
              </View>
              <CaretRightIcon size={16} color={colors.muted} />
            </Pressable>
          ))}
          {stats.diff != null ? (
            <View style={[styles.rec, stats.records.length > 0 && styles.line]}>
              <View style={[styles.dot, { backgroundColor: colors.track }]} />
              <View style={{ flex: 1 }}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {stats.diff === 0 ? 'Тоннаж как в прошлый раз' : `Тоннаж на ${Math.abs(stats.diff)}% ${stats.diff > 0 ? 'больше' : 'меньше'}`}
                </Text>
                <Text variant="caption" color="muted">
                  чем {WEEKDAY_LAST[weekdayIndex(stats.prevSame!.date)]}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: space.xs }}>
        <Text variant="bodySStrong" style={{ paddingHorizontal: space.xxs }}>
          Как ощущения?
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Как ощущения">
          {(
            [
              ['easy', 'Легко'],
              ['ok', 'Нормально'],
              ['hard', 'Тяжело'],
            ] as const
          ).map(([v, label]) => (
            <Chip key={v} role="radio" label={label} selected={feeling === v} height={44} onPress={() => setFeeling(v)} style={{ flex: 1 }} />
          ))}
        </View>
        <View style={styles.noteBox}>
          <Text variant="caption" color="muted">
            Заметка к тренировке
          </Text>
          <TextInput value={note} onChangeText={setNote} placeholder="Например, колено в выпадах в норме" placeholderTextColor={colors.disabled} style={styles.noteInput} accessibilityLabel="Заметка к тренировке" />
        </View>
      </View>

      {nxt ? (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
          Следующая: {nxt.day.title}, {WEEKDAY_FULL[weekdayIndex(nxt.date)]}
          {nxt.day.time ? ` в ${nxt.day.time}` : ''}
        </Text>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.training, borderRadius: radius.xl, gap: space.xs, padding: space.lg, marginTop: space.xs },
  tick: { backgroundColor: colors.ink, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 48, height: 48 },
  stats: { flexDirection: 'row', gap: space.xs },
  stat: { backgroundColor: colors.surface, borderRadius: radius.md, flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: space.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.md },
  rec: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  dot: { borderRadius: radius.full, width: 8, height: 8 },
  noteBox: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.xs },
  noteInput: { fontFamily: 'Manrope_400Regular', fontSize: 14, color: colors.ink, minHeight: 24, padding: 0 },
});
