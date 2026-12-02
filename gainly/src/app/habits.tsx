import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { DropIcon, FireIcon, FootprintsIcon, PlusIcon } from 'phosphor-react-native';
import { loadHabits, scheduleText, type HabitRow } from '../features/habits/data';
import { openStepsScreen } from '../features/steps/connect';
import { getAppSettings } from '../shared/db/meta';
import { STEPS_ID, WATER_ID } from '../features/habits/lib/habits';
import { addValue, archiveHabit, saveHabit, setValue } from '../features/habits/repo';
import { useQuery } from '../shared/hooks/useQuery';
import { today, WEEKDAY_SHORT } from '../shared/lib/dates';
import { formatNumber, plural } from '../shared/lib/format';
import type { HabitSchedule } from '../shared/db/types';
import { colors, radius, space } from '../shared/theme/tokens';
import { BottomSheet } from '../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../shared/ui/Button';
import { CheckCircle, RoundButton, Segmented } from '../shared/ui/controls/controls';
import { NumberField, TextField } from '../shared/ui/fields/TextField';
import { IconTile, ListRow, EmptyState } from '../shared/ui/Blocks/blocks';
import { Header, Page } from '../shared/ui/Page/Page';
import { Text } from '../shared/ui/Text';

const TINTS = ['#FFF1C2', '#E9E2FF', '#FFE3EF', '#FFE3C7', '#DDEFD2', '#D7E8FF'];
const HEAT = ['#F1EBDF', '#CDEBBE', '#8BCB6A', '#4E8F33'];
const daysWord: [string, string, string] = ['день', 'дня', 'дней'];
const weeksWord: [string, string, string] = ['неделя', 'недели', 'недель'];

function streakText(r: HabitRow) {
  const w = r.streakUnit === 'weeks' ? weeksWord : daysWord;
  return r.streak > 0 ? `серия ${r.streak} ${plural(r.streak, w)}` : 'серия начнётся сегодня';
}

/** 2.3 Привычки. */
export default function Habits() {
  const key = today();
  const { data } = useQuery(() => loadHabits(key), [key]);
  const [sheet, setSheet] = useState(false);
  const { data: app } = useQuery(getAppSettings);
  const fromHealth = (app?.stepsSource ?? 'manual') !== 'manual';
  const stepsSourceName = app?.stepsSource === 'samsung' ? 'Samsung Health' : 'шагомер';
  if (!data) return <Page header={<Header title="Привычки" />}>{null}</Page>;

  const rowSub = (r: HabitRow) => {
    const h = r.habit;
    if (h.id === WATER_ID) return `${formatNumber(r.value / 1000, r.value % 100 ? 2 : 1).replace(/,00$/, '')} из ${formatNumber((h.target ?? 2000) / 1000, 0)} л, ${streakText(r)}`;
    if (h.id === STEPS_ID) return `${formatNumber(r.value)} из ${formatNumber(h.target ?? 8000)}${fromHealth ? `, ${stepsSourceName}` : ''}, ${streakText(r)}`;
    if (h.kind === 'count') return `${formatNumber(r.value)} из ${formatNumber(h.target ?? 1)} ${h.unit ?? ''}, ${streakText(r)}`;
    return `${scheduleText(h)}, ${streakText(r)}`;
  };

  const confirmArchive = (r: HabitRow) =>
    Alert.alert(`Убрать «${r.habit.name}»?`, 'История останется, но привычка пропадёт из списка.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Убрать', style: 'destructive', onPress: () => archiveHabit(r.habit.id) },
    ]);

  const custom = data.rows.filter((r) => !r.builtin);
  return (
    <Page
      gap={space.sm}
      header={<Header title="Привычки" right={<RoundButton icon={PlusIcon} label="Новая привычка" bg={colors.accent} iconSize={22} onPress={() => setSheet(true)} />} />}
    >
      <View style={styles.top}>
        <Text variant="h2">
          Сегодня {data.doneCount} из {data.plannedCount}
        </Text>
        <View style={styles.streak} accessibilityLabel={`Серия ${data.streak}`}>
          <FireIcon size={16} color={colors.streak} />
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            серия {data.streak}
          </Text>
        </View>
      </View>

      <View style={{ gap: space.xs }}>
        {data.rows
          .filter((r) => r.builtin)
          .map((r) => {
            const water = r.habit.id === WATER_ID;
            const step = r.habit.step ?? 250;
            return (
              <View key={r.habit.id} style={styles.row} accessibilityLabel={r.habit.name}>
                <IconTile icon={water ? DropIcon : FootprintsIcon} bg={water ? colors.waterSoft : colors.activitySoft} />
                <ListRow title={r.habit.name} sub={rowSub(r)} titleStyle="strong" />
                {!water && !fromHealth ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Подключить шаги" onPress={openStepsScreen} style={[styles.pill, { backgroundColor: colors.accent }]}>
                    <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      Подключить
                    </Text>
                  </Pressable>
                ) : null}
                {water ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Убрать 250 мл" disabled={r.value <= 0} onPress={() => addValue(r.habit.id, -step, key)} style={[styles.pill, { backgroundColor: colors.waterSoft, opacity: r.value <= 0 ? 0.4 : 1 }]}>
                    <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                      −{step}
                    </Text>
                  </Pressable>
                ) : null}
                {water || !fromHealth ? <Pressable accessibilityRole="button" accessibilityLabel={water ? 'Добавить 250 мл' : 'Добавить 1000 шагов'} onPress={() => addValue(r.habit.id, step, key, water ? 4000 : 100000)} style={[styles.pill, { backgroundColor: water ? colors.waterSoft : colors.activitySoft }]}>
                  <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                    +{step}
                  </Text>
                </Pressable> : null}
              </View>
            );
          })}
        {custom.map((r, i) => (
          <Pressable key={r.habit.id} onLongPress={() => confirmArchive(r)} accessibilityActions={[{ name: 'delete', label: 'Убрать привычку' }]} onAccessibilityAction={() => confirmArchive(r)} accessibilityLabel={r.habit.name} style={[styles.row, !r.scheduled && { opacity: 0.55 }]}>
            <IconTile bg={TINTS[i % TINTS.length]}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {r.habit.name.trim()[0]?.toUpperCase()}
              </Text>
            </IconTile>
            <ListRow title={r.habit.name} sub={rowSub(r)} />
            {r.habit.kind === 'check' ? (
              <CheckCircle checked={r.done} label={r.habit.name} onPress={() => setValue(r.habit.id, key, r.done ? 0 : 1)} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Добавить ${r.habit.step ?? 1} к «${r.habit.name}»`} onPress={() => addValue(r.habit.id, r.habit.step ?? 1, key)} style={[styles.pill, { backgroundColor: colors.activitySoft }]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  +{r.habit.step ?? 1}
                </Text>
              </Pressable>
            )}
          </Pressable>
        ))}
        {custom.length === 0 ? <EmptyState title="Добавь свою привычку" text="Витамины, растяжка, без сладкого после 18:00. Нажми «+» вверху." /> : null}
      </View>

      <View style={styles.heat} accessibilityLabel="Последние 12 недель">
        <View style={styles.heatHead}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Последние 12 недель
          </Text>
          <Text variant="caption" color="muted">
            выполнено {data.percent}%
          </Text>
        </View>
        <View accessibilityRole="image" accessibilityLabel="Тепловая карта выполнения привычек за 12 недель" style={styles.grid}>
          {Array.from({ length: 12 }, (_, w) => (
            <View key={w} style={styles.col}>
              {data.heat.slice(w * 7, w * 7 + 7).map((c) => (
                <View key={c.date} style={[styles.cell, { backgroundColor: c.level == null ? colors.bg : HEAT[c.level] }]} />
              ))}
            </View>
          ))}
        </View>
        <View style={styles.legend}>
          <Text variant="caption" color="muted">
            меньше
          </Text>
          {HEAT.map((c) => (
            <View key={c} style={{ backgroundColor: c, borderRadius: 3, width: 12, height: 12 }} />
          ))}
          <Text variant="caption" color="muted">
            больше
          </Text>
        </View>
      </View>

      <NewHabitSheet visible={sheet} onClose={() => setSheet(false)} />
    </Page>
  );
}

function NewHabitSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'check' | 'count'>('check');
  const [days, setDays] = useState([true, true, true, true, true, true, true]);
  const [target, setTarget] = useState<number | null>(null);
  const [unit, setUnit] = useState('');
  const [step, setStep] = useState<number | null>(1);
  const [error, setError] = useState<string | undefined>();

  const create = async () => {
    const chosen = days.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
    if (!name.trim()) return setError('Напиши название');
    if (!chosen.length) return setError('Выбери хотя бы один день');
    if (kind === 'count' && (!target || target <= 0)) return setError('Укажи цель, например 10');
    const schedule: HabitSchedule = chosen.length === 7 ? { type: 'daily' } : { type: 'weekdays', days: chosen };
    await saveHabit({ name: name.trim(), kind, schedule, ...(kind === 'count' ? { target: target!, unit: unit.trim() || undefined, step: step && step > 0 ? step : 1 } : {}) });
    setName('');
    setError(undefined);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Новая привычка">
      <TextField label="Название" value={name} onChangeText={setName} placeholder="Например, планка 2 минуты" error={error} />
      <Segmented
        label="Тип"
        value={kind}
        onChange={setKind}
        height={40}
        options={[
          { value: 'check', label: 'Отметка' },
          { value: 'count', label: 'Число с целью' },
        ]}
      />
      {kind === 'count' ? (
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <NumberField label="Цель в день" value={target} onValue={setTarget} style={{ flex: 1 }} big />
          <TextField label="Единица" value={unit} onChangeText={setUnit} placeholder="стаканов" style={{ flex: 1 }} />
          <NumberField label="Шаг" value={step} onValue={setStep} style={{ width: 72 }} big />
        </View>
      ) : null}
      <View style={{ gap: space.xs }}>
        <Text variant="bodySStrong">По каким дням</Text>
        <View style={{ flexDirection: 'row', gap: space.xxs }}>
          {WEEKDAY_SHORT.map((label, i) => (
            <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: days[i] }} accessibilityLabel={label} onPress={() => setDays((d) => d.map((v, j) => (j === i ? !v : v)))} style={[styles.day, { backgroundColor: days[i] ? colors.ink : colors.surface }]}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', color: days[i] ? colors.surface : colors.ink }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Button label="Создать привычку" size="lg" fullWidth onPress={create} style={{ borderRadius: 20, height: 56 }} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xxs, paddingTop: space.xxs },
  streak: { backgroundColor: colors.surface, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: space.xxs, height: 32, paddingHorizontal: space.sm },
  row: { backgroundColor: colors.surface, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: space.sm },
  pill: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 36, paddingHorizontal: space.sm },
  heat: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  heatHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  grid: { flexDirection: 'row', gap: 3 },
  col: { flex: 1, gap: 3 },
  cell: { borderRadius: 4, height: 14 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.xxs },
  day: { borderRadius: radius.sm, flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 },
});
