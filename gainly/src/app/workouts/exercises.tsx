import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { BarbellIcon, MagnifyingGlassIcon } from 'phosphor-react-native';
import { indexOfLetter, lettersOf } from '../../features/nutrition/lib/letters';
import { isPinned, pinIds, sortPinned, togglePin } from '../../features/nutrition/pins';
import { MUSCLE_GROUPS } from '../../features/workouts/data';
import { exerciseHistory } from '../../features/workouts/lib/training';
import { useExercisePicker } from '../../features/workouts/picker';
import { createExercise, finishedWorkouts, listExercises } from '../../features/workouts/repo';
import { useLetterJump } from '../../shared/hooks/useLetterJump';
import { useQuery } from '../../shared/hooks/useQuery';
import { getAppSettings } from '../../shared/db/meta';
import { compareRu } from '../../shared/lib/compareRu';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, MUSCLE_TINT } from '../../shared/db/seed/exercises';
import type { Equipment, Exercise, Muscle } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../shared/ui/Button';
import { CheckBox, Chip } from '../../shared/ui/controls/controls';
import { TextField } from '../../shared/ui/fields/TextField';
import { ListCard } from '../../shared/ui/Blocks/blocks';
import { LetterIndex } from '../../shared/ui/LetterIndex/LetterIndex';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

const normText = (s: string) => s.toLowerCase().replace(/ё/g, 'е').trim();

/** 4.5 Выбор упражнения (можно отметить несколько). */
export default function ExercisePicker() {
  const { onPick, ctaLabel, exclude } = useExercisePicker();
  const { data: all } = useQuery(listExercises);
  const { data: workouts } = useQuery(() => finishedWorkouts());
  const { data: pins } = useQuery(pinIds);
  const { data: app } = useQuery(getAppSettings);
  const compact = !!app?.compactLists;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const letters = useLetterJump(scrollRef);
  const [group, setGroup] = useState<Muscle | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);

  const best = useMemo(() => {
    const m = new Map<string, number>();
    for (const ex of all ?? []) {
      const h = exerciseHistory(workouts ?? [], ex.id);
      if (h.length) m.set(ex.id, Math.max(...h.map((s) => s.weight)));
    }
    return m;
  }, [all, workouts]);

  const list = useMemo(() => sortPinned((all ?? []).filter((e) => (group === 'all' || e.muscle === group) && (!query.trim() || normText(e.name).includes(normText(query)))).sort((a, b) => Number(best.has(b.id)) - Number(best.has(a.id)) || compareRu(a.name, b.name)), pins ?? [], 'exercise', (e) => e.id), [all, group, query, best, pins]);

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const done = () => {
    onPick?.((all ?? []).filter((e) => sel.includes(e.id)));
    router.back();
  };

  return (
    <Page
      header={<Header title="Упражнения" />}
      scrollRef={scrollRef}
      bottom={<Button label={sel.length ? `${ctaLabel}: ${sel.length}` : 'Выбери упражнения'} size="lg" fullWidth disabled={!sel.length} onPress={done} />}
    >
      <View style={styles.search}>
        <MagnifyingGlassIcon size={18} color={colors.muted} />
        <TextInput accessibilityLabel="Поиск упражнения" value={query} onChangeText={setQuery} placeholder="Название упражнения" placeholderTextColor={colors.disabled} style={styles.input} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }} style={{ flexGrow: 0 }} accessibilityRole="tablist">
        {MUSCLE_GROUPS.map((g) => (
          <Chip key={g.id} label={g.label} role="tab" selected={group === g.id} height={36} onPress={() => setGroup(g.id)} />
        ))}
      </ScrollView>

      <View onLayout={letters.onListLayout}>
      <ListCard style={{ paddingHorizontal: space.sm, paddingRight: list.length > 24 && !query.trim() ? 22 : space.sm }}>
        {list.map((e, i) => {
          const used = exclude.includes(e.id);
          const on = sel.includes(e.id);
          const b = best.get(e.id);
          const pinned = isPinned(pins ?? [], 'exercise', e.id);
          return (
            <Pressable key={e.id} disabled={used} accessibilityRole="checkbox" accessibilityState={{ checked: on || used, disabled: used }} onLayout={(ev) => letters.onRowLayout(i, ev)} onPress={() => toggle(e.id)} onLongPress={() => togglePin('exercise', e.id)} style={[styles.row, compact && { minHeight: 48, paddingVertical: 6 }, { opacity: used ? 0.5 : 1 }]}>
              <View style={[styles.tile, { backgroundColor: MUSCLE_TINT[e.muscle] }]}>
                <BarbellIcon size={20} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodySStrong">{pinned ? '★ ' : ''}{e.name}</Text>
                {compact ? null : (
                <Text variant="caption" color="muted">
                  {used ? 'в шаблоне' : `${EQUIPMENT_LABEL[e.equipment]}${b ? `, рекорд ${String(b).replace('.', ',')} кг` : ''}`}
                </Text>
                )}
              </View>
              <CheckBox checked={on || used} />
            </Pressable>
          );
        })}
        {list.length === 0 ? (
          <Text variant="bodyS" color="muted" style={{ textAlign: 'center', padding: space.md }}>
            Ничего не нашлось
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setSheet(true)} style={{ paddingVertical: space.sm }}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            + Своё упражнение
          </Text>
        </Pressable>
      </ListCard>
      {list.length > 24 && !query.trim() ? (
        <LetterIndex letters={lettersOf(list.map((e) => e.name))} onPick={(l) => letters.jump(indexOfLetter(list, l, (e) => e.name))} />
      ) : null}
      </View>

      <NewExerciseSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        defaultMuscle={group === 'all' ? 'legs' : group}
        onCreated={(e) => {
          setSel((s) => [...s, e.id]);
          setSheet(false);
        }}
      />
    </Page>
  );
}

function NewExerciseSheet({ visible, onClose, defaultMuscle, onCreated }: { visible: boolean; onClose: () => void; defaultMuscle: Muscle; onCreated: (e: Exercise) => void }) {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle>(defaultMuscle);
  const [equipment, setEquipment] = useState<Equipment>('dumbbell');
  const [track, setTrack] = useState<'reps' | 'time'>('reps');
  const [error, setError] = useState<string | undefined>();
  const create = async () => {
    if (!name.trim()) return setError('Напиши название');
    const e = await createExercise({ name: name.trim(), muscle, equipment, track: equipment === 'bodyweight' ? track : 'load' });
    setName('');
    setError(undefined);
    onCreated(e);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Своё упражнение">
      <TextField label="Название" value={name} onChangeText={setName} placeholder="Например, тяга Т-грифа" error={error} />
      <View style={styles.wrap}>
        {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
          <Chip key={m} label={MUSCLE_LABEL[m]} selected={m === muscle} height={36} onPress={() => setMuscle(m)} />
        ))}
      </View>
      <View style={styles.wrap}>
        {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((q) => (
          <Chip key={q} label={EQUIPMENT_LABEL[q]} selected={q === equipment} height={36} onPress={() => setEquipment(q)} />
        ))}
      </View>
      {equipment === 'bodyweight' ? (
        <View style={styles.wrap}>
          <Chip label="Повторы" selected={track === 'reps'} height={36} onPress={() => setTrack('reps')} />
          <Chip label="На время" selected={track === 'time'} height={36} onPress={() => setTrack('time')} />
        </View>
      ) : null}
      <Button label="Создать упражнение" size="lg" fullWidth onPress={create} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  search: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 48, paddingHorizontal: space.md },
  input: { fontFamily: 'Manrope_400Regular', fontSize: 16, color: colors.ink, flex: 1, padding: 0 },
  row: { borderBottomWidth: 1, borderBottomColor: colors.divider, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingVertical: 10 },
  tile: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
