import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Vibration, View } from 'react-native';
import { CaretDownIcon, ChartBarIcon, CheckIcon, DotsThreeIcon } from 'phosphor-react-native';
import { pickExercises } from '../../features/workouts/picker';
import { restLeft, useSession } from '../../features/workouts/session';
import { tonnage } from '../../features/workouts/lib/training';
import { getRestSettings } from '../../shared/db/meta';
import { useQuery } from '../../shared/hooks/useQuery';
import { mmss } from '../../shared/lib/dates';
import { formatNumber } from '../../shared/lib/format';
import { cancelReminder, REMINDER, scheduleIn } from '../../shared/lib/notifications';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../shared/ui/Button';
import { EmptyState, SegmentBar } from '../../shared/ui/Blocks/blocks';
import { NumberInline } from '../../shared/ui/fields/NumberInline';
import { RoundButton, StepButton } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const kg = (n: number) => String(n).replace('.', ',');

/** 4.6 Активная тренировка: таймер отдыха, подходы, переход между упражнениями. */
export default function ActiveWorkout() {
  useKeepAwake(); // экран не гаснет, пока идёт тренировка (Wake Lock из ТЗ)
  const session = useSession((s) => s.session);
  const act = useSession.getState();
  const { data: rest } = useQuery(getRestSettings);
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const toast = useToast((s) => s.show);
  const warned = useRef<number | null>(null);
  const buzzed = useRef<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Уведомление о конце отдыха для свёрнутого приложения; перезапускается при каждом изменении таймера.
  const endsAt = session?.rest?.endsAt;
  useEffect(() => {
    const sec = endsAt ? Math.ceil((endsAt - Date.now()) / 1000) : 0;
    if (!rest?.notify || sec <= 1) {
      void cancelReminder(REMINDER.rest);
      return;
    }
    // Без cleanup: если свернуть тренировку, экран закроется, а напоминание о конце отдыха должно дожить. Снимает его сессия при завершении.
    void scheduleIn(REMINDER.rest, sec, { title: 'Отдых закончился', body: 'Пора на следующий подход', sound: rest.sound });
  }, [endsAt, rest?.notify, rest?.sound]);

  const left = restLeft(session?.rest ?? null, now);

  // Вибрация за 10 секунд до конца и в момент окончания.
  useEffect(() => {
    if (!session?.rest || !endsAt) return;
    if (rest?.warn && left === 10 && warned.current !== endsAt) {
      warned.current = endsAt;
      Vibration.vibrate(150);
    }
    if (left === 0 && buzzed.current !== endsAt) {
      buzzed.current = endsAt;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [left, endsAt, rest?.warn, session?.rest]);

  if (!session) {
    return (
      <Page header={<Header title="Тренировка" />}>
        <EmptyState icon={ChartBarIcon} title="Тренировка не идёт" text="Начни её из плана на вкладке «Зал» или с главного экрана." action={<Button label="К плану" onPress={() => router.replace('/workouts')} />} />
      </Page>
    );
  }

  const total = session.exercises.length;
  const ex = session.exercises[session.exIdx];
  const mins = Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 60_000));
  const ton = tonnage(session.done);
  const resting = left > 0;
  const transition = session.rest?.kind === 'ex';
  const cur = ex ? ex.sets.findIndex((s) => !s.done) : -1;
  const allDone = !!ex && cur === -1;
  const last = session.exIdx >= total - 1;
  const next = session.exercises[session.exIdx + 1];
  const base = ex?.restSec ?? 0;

  /** После действия берём свежее время: иначе таймер минуту-другую показывал бы лишнюю секунду от прошлого тика. */
  const refresh = () => setNow(Date.now());
  const main = async () => {
    if (!ex) return;
    if (!allDone) await act.completeSet();
    else if (!last) await act.nextExercise();
    else return finish();
    refresh();
  };

  const finish = async () => {
    const w = await act.finish();
    if (w) router.replace({ pathname: '/workouts/done', params: { id: w.id } });
    else {
      toast({ message: 'Подходов не было, тренировка не сохранена' });
      router.back();
    }
  };

  const confirmFinish = () =>
    Alert.alert('Завершить тренировку?', 'Выполненные подходы сохранятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Завершить', onPress: finish },
    ]);
  const confirmCancel = () =>
    Alert.alert('Отменить тренировку?', 'Выполненные подходы не сохранятся.', [
      { text: 'Назад', style: 'cancel' },
      {
        text: 'Отменить',
        style: 'destructive',
        onPress: async () => {
          await act.cancel();
          router.back();
        },
      },
    ]);

  const restNote = transition
    ? `Переход между упражнениями: ${mmss(rest?.between ?? 120)} по умолчанию`
    : ex && session.delta !== 0
      ? `Отдых для «${ex.name}»: ${mmss(Math.max(15, base + session.delta))} вместо ${mmss(base)}. Запомнить на будущее?`
      : ex && session.justSaved
        ? `Сохранено: отдых для «${ex.name}» теперь ${mmss(base)}`
        : ex
          ? `Отдых для «${ex.name}»: ${mmss(base)}${rest?.custom[ex.exerciseId] ? ', свой для упражнения' : ', по умолчанию'}`
          : '';

  return (
    <Page
      gap={space.sm}
      header={
        <Header
          left={<RoundButton icon={CaretDownIcon} label="Свернуть тренировку" onPress={() => router.back()} />}
          title={session.title}
          subtitle={`Идёт ${mins} мин, тоннаж ${formatNumber(Math.round(ton))} кг`}
          right={<RoundButton icon={DotsThreeIcon} label="Ещё" onPress={() => setMenu(true)} />}
        />
      }
      bottom={
        ex ? (
          <Button
            label={session.exercises.length && allDone ? (last ? 'Завершить тренировку' : 'Следующее упражнение') : 'Подход выполнен'}
            icon={CheckIcon}
            size="lg"
            fullWidth
            onPress={main}
            style={{ backgroundColor: colors.ink }}
          />
        ) : null
      }
    >
      {total > 0 ? <SegmentBar total={total} filled={session.exIdx} current={session.exIdx} currentColor={colors.training} label={`Выполнено упражнений: ${session.exIdx} из ${total}`} /> : null}

      {!ex ? (
        <EmptyState
          icon={ChartBarIcon}
          title="Добавь первое упражнение"
          text="Свободная тренировка: выбери упражнения, вес и повторы подставятся по истории."
          action={<Button label="Выбрать упражнения" onPress={() => pickExercises((list) => act.addExercises(list), { ctaLabel: 'Добавить в тренировку' })} />}
        />
      ) : (
        <>
          <View style={[styles.timer, { backgroundColor: session.rest ? (resting ? colors.training : colors.activitySoft) : colors.surface }]} accessibilityLiveRegion="polite" accessibilityLabel="Таймер отдыха">
            <View style={{ gap: space.xxs, flex: 1 }}>
              <Text variant="bodySStrong" color="trainingInk">
                {!session.rest ? 'Таймер отдыха' : resting ? (transition ? 'Переход, следующее упражнение через' : 'Отдых, следующий подход через') : 'Отдых закончился'}
              </Text>
              <Text variant="numXl" style={{ fontVariant: ['tabular-nums'] }}>
                {!session.rest ? mmss(base) : resting ? mmss(left) : 'Готова'}
              </Text>
            </View>
            {session.rest ? (
              <View style={{ gap: space.xs }}>
                <View style={{ flexDirection: 'row', gap: space.xs }}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Убрать 15 секунд" onPress={() => { act.adjustRest(-15); refresh(); }} style={styles.adj}>
                    <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      −15
                    </Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Добавить 15 секунд" onPress={() => { act.adjustRest(15); refresh(); }} style={styles.adj}>
                    <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      +15
                    </Text>
                  </Pressable>
                </View>
                <Button label="Пропустить" size="sm" fullWidth onPress={() => { act.skipRest(); refresh(); }} style={{ height: 44 }} />
              </View>
            ) : null}
          </View>

          <View style={styles.note}>
            <Text variant="caption" color="inkSoft" style={{ flex: 1 }}>
              {restNote}
            </Text>
            {session.delta !== 0 && !transition ? (
              <Pressable accessibilityRole="button" onPress={act.rememberRest} style={[styles.small, { backgroundColor: colors.trainingSoft }]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Запомнить
                </Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => router.push('/settings/rest')} style={[styles.small, { backgroundColor: colors.bg }]}>
                <Text variant="bodySStrong">Настроить</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.card} accessibilityLabel="Текущее упражнение">
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xs }}>
              <View style={{ flex: 1 }}>
                <Text variant="caption" color="muted">
                  Упражнение {session.exIdx + 1} из {total}
                </Text>
                <Text variant="h2">{ex.name}</Text>
                <Text variant="caption" color="muted">
                  Прошлый раз: {ex.last}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="История упражнения" onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.exerciseId } })} style={styles.history}>
                <ChartBarIcon size={18} color={colors.ink} />
              </Pressable>
            </View>

            <View style={{ gap: space.xxs }}>
              {ex.sets.map((s, i) => {
                const current = i === cur;
                return (
                  <View key={i} style={[styles.set, current && { backgroundColor: colors.foodSoft }]}>
                    <View style={[styles.badge, { backgroundColor: s.done ? colors.activity : current ? colors.ink : colors.line }]}>
                      {s.done ? <CheckIcon size={14} color={colors.ink} weight="bold" /> : (
                        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', color: current ? colors.surface : colors.muted }}>
                          {i + 1}
                        </Text>
                      )}
                    </View>
                    {current ? (
                      <View style={styles.editor}>
                        <View style={styles.field}>
                          <StepButton kind="minus" size={32} label="Меньше вес" onPress={() => act.adjustSet(i, { weight: s.weight - (ex.step || 2.5) })} />
                          <NumberInline label="Вес, кг" unit="кг" width={92} value={s.weight} onValue={(w) => act.adjustSet(i, { weight: w })} />
                          <StepButton kind="plus" size={32} label="Больше вес" onPress={() => act.adjustSet(i, { weight: s.weight + (ex.step || 2.5) })} />
                        </View>
                        <View style={styles.field}>
                          <StepButton kind="minus" size={32} label="Меньше повторов" onPress={() => act.adjustSet(i, { reps: s.reps - 1 })} />
                          <NumberInline label="Повторы" unit="раз" width={84} min={1} integer maxLength={3} value={s.reps} onValue={(r) => act.adjustSet(i, { reps: r })} />
                          <StepButton kind="plus" size={32} label="Больше повторов" onPress={() => act.adjustSet(i, { reps: s.reps + 1 })} />
                        </View>
                      </View>
                    ) : (
                      <>
                        <Text variant="bodyStrong" style={{ color: s.done ? colors.ink : colors.muted, flex: 1 }}>
                          {kg(s.weight)} кг × {s.reps}
                        </Text>
                        <Text variant="caption" color="muted">
                          {s.done ? 'готово' : 'план'}
                        </Text>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          {next ? (
            <View style={styles.next}>
              <Text variant="caption" color="muted">
                Дальше
              </Text>
              <Text variant="bodySStrong">
                {next.name}, {next.sets.length} × {next.repsMin === next.repsMax ? next.repsMax : `${next.repsMin}–${next.repsMax}`}
              </Text>
            </View>
          ) : null}
        </>
      )}

      <BottomSheet visible={menu} onClose={() => setMenu(false)} title="Тренировка">
        <Button
          label="Добавить упражнение"
          variant="secondary"
          fullWidth
          onPress={() => {
            setMenu(false);
            pickExercises((list) => act.addExercises(list), { ctaLabel: 'Добавить в тренировку', exclude: session.exercises.map((e) => e.exerciseId) });
          }}
        />
        <Button label="Завершить досрочно" variant="secondary" fullWidth onPress={() => { setMenu(false); confirmFinish(); }} />
        <Button label="Отменить тренировку" variant="danger" fullWidth onPress={() => { setMenu(false); confirmCancel(); }} />
      </BottomSheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  timer: { borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  adj: { backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 56, height: 44 },
  note: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48, paddingVertical: space.xs, paddingLeft: space.md, paddingRight: space.xs },
  small: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 36, paddingHorizontal: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  history: { backgroundColor: colors.bg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  set: { borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, padding: space.xs },
  badge: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
  editor: { flex: 1, flexDirection: 'row', gap: space.xs },
  field: { backgroundColor: colors.surface, borderRadius: radius.sm, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.xxs },
  next: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
});
