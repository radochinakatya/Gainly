import type { ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { getRestSettings, META, setMeta } from '../../../shared/db/meta';
import { restFor, trackOf } from '../../../features/workouts/lib/training';
import { beginWorkout } from '../../../features/workouts/begin';
import { pickExercises } from '../../../features/workouts/picker';
import { getActivePlan, listExercises, savePlan } from '../../../features/workouts/repo';
import { useQuery } from '../../../shared/hooks/useQuery';
import { mmss, restLabel, WEEKDAY_SHORT } from '../../../shared/lib/dates';
import type { Exercise, PlanDay, PlanExercise, RestSettings, TrainingPlan } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { BottomSheet } from '../../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../../shared/ui/Button';
import { DragList, moveItem } from '../../../shared/ui/DragList/DragList';
import { NumberInline } from '../../../shared/ui/fields/NumberInline';
import { StepButton } from '../../../shared/ui/controls/controls';
import { TextField } from '../../../shared/ui/fields/TextField';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

const reps = (i: PlanExercise) => (i.repsMin === i.repsMax ? `${i.repsMin}` : `${i.repsMin}–${i.repsMax}`);
const kg = (n: number) => String(n).replace('.', ',');

/** Оценка длительности: подход ≈ минута работы плюс отдых. */
export const estimateMinutes = (items: PlanExercise[], exercises: Exercise[], rest: RestSettings) =>
  Math.round(items.reduce((t, i) => t + i.sets * (60 + (exercises.find((e) => e.id === i.exerciseId) ? restFor(exercises.find((e) => e.id === i.exerciseId)!, rest) : 90)), 0) / 60);

/** 4.4 День плана: название, дни недели, время, упражнения. */
export default function DayEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: plan } = useQuery(getActivePlan);
  const { data: exercises } = useQuery(listExercises);
  const { data: rest } = useQuery(getRestSettings);
  const [edited, setDay] = useState<PlanDay | undefined>();
  const day = edited ?? plan?.days.find((d) => d.id === id);
  const [editing, setEditing] = useState<number | null>(null);
  const [timeSheet, setTimeSheet] = useState(false);
  const toast = useToast((s) => s.show);

  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  if (!plan || !day || !exercises || !rest) return <Page header={<Header title="День плана" />}>{null}</Page>;

  const patch = (p: Partial<PlanDay>) => setDay({ ...day, ...p });
  const setItem = (i: number, p: Partial<PlanExercise>) => patch({ items: day.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  const save = async (leave = true) => {
    const next: TrainingPlan = { ...plan, days: plan.days.map((d) => (d.id === day.id ? { ...day, title: day.title.trim() || 'Тренировка' } : d)) };
    await savePlan(next);
    toast({ message: 'День плана сохранён', tone: 'success' });
    if (leave) router.back();
  };

  const remove = () =>
    Alert.alert('Удалить день?', 'Прошлые тренировки останутся в истории.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await savePlan({ ...plan, days: plan.days.filter((d) => d.id !== day.id) });
          router.back();
        },
      },
    ]);

  const item = editing != null ? day.items[editing] : undefined;
  const ex = item ? byId.get(item.exerciseId) : undefined;

  return (
    <Page
      header={<Header title="День плана" />}
      bottom={
        <View style={{ gap: space.xs }}>
          <Button
            label="Начать эту тренировку"
            size="lg"
            fullWidth
            onPress={async () => {
              await save(false);
              await beginWorkout(day.id);
            }}
          />
          <Button label="Сохранить изменения" variant="secondary" size="lg" fullWidth onPress={() => save()} />
        </View>
      }
    >
      <TextField label="Название" value={day.title} onChangeText={(title) => patch({ title })} big />

      <View style={{ gap: space.xs }}>
        <Text variant="bodySStrong" style={{ paddingHorizontal: space.xxs }}>
          Дни и время
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xxs }}>
          {WEEKDAY_SHORT.map((label, i) => {
            const on = day.weekdays.includes(i);
            return (
              <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => patch({ weekdays: on ? day.weekdays.filter((x) => x !== i) : [...day.weekdays, i].sort() })} style={[styles.day, { backgroundColor: on ? colors.ink : colors.surface }]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', color: on ? colors.surface : colors.ink }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel={`Время тренировки ${day.time ?? 'не задано'}`} onPress={() => setTimeSheet(true)} style={[styles.day, { backgroundColor: colors.surface, flex: 0, width: 64 }]}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {day.time ?? '—'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.head}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Упражнения
          </Text>
          <Text variant="bodyS" color="muted">
            ≈ {estimateMinutes(day.items, exercises, rest)} минут
          </Text>
        </View>
        {day.items.length === 0 ? (
          <Text variant="bodyS" color="muted" style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space.sm }}>
            Пока пусто. Добавь упражнения кнопкой ниже.
          </Text>
        ) : null}
        <DragList
          items={day.items}
          keyOf={(it, i) => `${it.exerciseId}-${day.items.slice(0, i).filter((x) => x.exerciseId === it.exerciseId).length}`}
          rowHeight={64}
          onReorder={(from, to) => patch({ items: moveItem(day.items, from, to) })}
          renderRow={(it, i) => {
          const e = byId.get(it.exerciseId);
          if (!e) return null;
          const r = restFor(e, rest);
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={`${e.name}: ${it.sets} по ${reps(it)}. Изменить`} onPress={() => setEditing(i)} style={styles.rowInner}>
              <View style={{ flex: 1 }}>
                <Text variant="bodySStrong">{e.name}</Text>
                <Text variant="caption" color="muted">
                  отдых {restLabel(r)}
                  {trackOf(e) === 'time' ? ', на время' : trackOf(e) === 'reps' ? ', свой вес' : it.startWeight ? `, начать с ${kg(it.startWeight)} кг` : ''}
                </Text>
              </View>
              <View style={styles.plan}>
                <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {it.sets} × {reps(it)}
                </Text>
              </View>
            </Pressable>
          );
          }}
        />
      </View>

      <Pressable accessibilityRole="button" onPress={() => pickExercises((list) => patch({ items: [...day.items, ...list.map((e): PlanExercise => ({ exerciseId: e.id, sets: 3, repsMin: trackOf(e) === 'time' ? 20 : e.compound ? 6 : 10, repsMax: trackOf(e) === 'time' ? 40 : e.compound ? 10 : 15 }))] }), { exclude: day.items.map((i) => i.exerciseId) })} style={styles.addBtn}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          + Добавить упражнение
        </Text>
      </Pressable>
      {plan.days.length > 1 ? <Button label="Удалить день" variant="danger" onPress={remove} style={{ alignSelf: 'center' }} /> : null}

      <BottomSheet visible={editing != null && !!item && !!ex} onClose={() => setEditing(null)} title={ex?.name}>
        {item && ex && editing != null ? (
          <>
            <Counter label="Подходы" value={String(item.sets)} input={<NumberInline label="Подходы" width={72} min={1} integer maxLength={1} value={item.sets} onValue={(n) => setItem(editing, { sets: Math.min(8, Math.max(1, Math.round(n))) })} />} onMinus={() => setItem(editing, { sets: Math.max(1, item.sets - 1) })} onPlus={() => setItem(editing, { sets: Math.min(8, item.sets + 1) })} />
            <Counter label={trackOf(ex) === 'time' ? 'Секунды от' : 'Повторы от'} value={String(item.repsMin)} input={<NumberInline label={trackOf(ex) === 'time' ? 'Секунды от' : 'Повторы от'} width={72} min={1} integer maxLength={3} value={item.repsMin} onValue={(n) => setItem(editing, { repsMin: Math.max(1, Math.round(n)), repsMax: Math.max(item.repsMax, Math.round(n)) })} />} onMinus={() => setItem(editing, { repsMin: Math.max(1, item.repsMin - (trackOf(ex) === 'time' ? 5 : 1)) })} onPlus={() => setItem(editing, { repsMin: item.repsMin + (trackOf(ex) === 'time' ? 5 : 1), repsMax: Math.max(item.repsMax, item.repsMin + (trackOf(ex) === 'time' ? 5 : 1)) })} />
            <Counter label={trackOf(ex) === 'time' ? 'Секунды до' : 'Повторы до'} value={String(item.repsMax)} input={<NumberInline label={trackOf(ex) === 'time' ? 'Секунды до' : 'Повторы до'} width={72} min={1} integer maxLength={3} value={item.repsMax} onValue={(n) => setItem(editing, { repsMax: Math.max(item.repsMin, Math.round(n)) })} />} onMinus={() => setItem(editing, { repsMax: Math.max(item.repsMin, item.repsMax - (trackOf(ex) === 'time' ? 5 : 1)) })} onPlus={() => setItem(editing, { repsMax: item.repsMax + (trackOf(ex) === 'time' ? 5 : 1) })} />
            {trackOf(ex) === 'load' ? (
              <Counter label="Стартовый вес, кг" value={kg(item.startWeight ?? 0)} input={<NumberInline label="Стартовый вес, кг" width={72} maxLength={6} value={item.startWeight ?? 0} onValue={(n) => setItem(editing, { startWeight: n })} />} onMinus={() => setItem(editing, { startWeight: Math.max(0, (item.startWeight ?? 0) - (ex.weightStep || 2.5)) })} onPlus={() => setItem(editing, { startWeight: (item.startWeight ?? 0) + (ex.weightStep || 2.5) })} />
            ) : null}
            <Counter
              label="Отдых"
              value={mmss(restFor(ex, rest))}
              onMinus={async () => {
                const sec = Math.max(15, restFor(ex, rest) - 15);
                const next = { ...rest, custom: { ...rest.custom, [ex.id]: sec } };
                await setMeta(META.rest, next);
              }}
              onPlus={async () => {
                const sec = Math.min(600, restFor(ex, rest) + 15);
                await setMeta(META.rest, { ...rest, custom: { ...rest.custom, [ex.id]: sec } });
              }}
            />
            <Button
              label="Убрать из дня"
              variant="danger"
              fullWidth
              onPress={() => {
                patch({ items: day.items.filter((_, j) => j !== editing) });
                setEditing(null);
              }}
            />
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={timeSheet} onClose={() => setTimeSheet(false)} title="Время тренировки">
        <TimeStepper value={day.time ?? '18:30'} onChange={(time) => patch({ time })} />
        <Button label="Готово" size="lg" fullWidth onPress={() => setTimeSheet(false)} />
        <Button label="Без времени" variant="ghost" fullWidth onPress={() => { patch({ time: undefined }); setTimeSheet(false); }} />
      </BottomSheet>
    </Page>
  );
}

function Counter({ label, value, onMinus, onPlus, input }: { label: string; value: string; onMinus: () => void; onPlus: () => void; input?: ReactNode }) {
  return (
    <View style={styles.counter}>
      <Text variant="bodySStrong" style={{ flex: 1 }}>
        {label}
      </Text>
      <StepButton kind="minus" size={40} label={`${label}: меньше`} onPress={onMinus} bg={colors.surface} />
      {input ?? (
        <Text variant="h3" style={{ textAlign: 'center', fontVariant: ['tabular-nums'], width: 64 }}>
          {value}
        </Text>
      )}
      <StepButton kind="plus" size={40} label={`${label}: больше`} onPress={onPlus} bg={colors.surface} />
    </View>
  );
}

/** Время кнопками «−/+» по 15 минут. */
function TimeStepper({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const [h, m] = value.split(':').map(Number);
  const shift = (d: number) => {
    const total = (((h * 60 + m + d) % 1440) + 1440) % 1440;
    onChange(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`);
  };
  return <Counter label="Начало" value={value} onMinus={() => shift(-15)} onPlus={() => shift(15)} />;
}

const styles = StyleSheet.create({
  day: { borderRadius: radius.sm, flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.sm },
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  rowInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  plan: { backgroundColor: colors.trainingSoft, borderRadius: radius.xs, paddingVertical: 2, paddingHorizontal: space.xs },
  addBtn: { borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: '#D9D0C2', alignItems: 'center', justifyContent: 'center', height: 48 },
  counter: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.md },
});
