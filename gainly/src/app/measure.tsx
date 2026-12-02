import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View , Pressable } from 'react-native';
import { Image } from 'expo-image';
import { CameraIcon, ImageIcon, XIcon } from 'phosphor-react-native';
import { deletePhotos, listPhotosOn, pickPhoto, savePhotos } from '../features/progress/photos';
import { lastValues, listMeasurements, MEASURE_ROWS, saveMeasurement, type MeasureKey } from '../features/progress/repo';
import { useQuery } from '../shared/hooks/useQuery';
import { formatDayLower, today } from '../shared/lib/dates';
import { formatNum } from '../shared/lib/format';
import { round } from '../shared/lib/parseNumber';
import { colors, radius, space } from '../shared/theme/tokens';
import { Button } from '../shared/ui/Button';
import { Note } from '../shared/ui/Blocks/blocks';
import { StepButton } from '../shared/ui/controls/controls';
import { NumberInline } from '../shared/ui/fields/NumberInline';
import { Header, Page } from '../shared/ui/Page/Page';
import { Text } from '../shared/ui/Text';

const DEFAULTS: Record<MeasureKey, number> = { weightKg: 60, waistCm: 70, hipsCm: 95, chestCm: 88, neckCm: 32 };

/** 5.2 Новый замер. */
export default function Measure() {
  const key = today();
  const { data: list } = useQuery(listMeasurements);
  const { data: stored } = useQuery(() => listPhotosOn(key), [key]);
  // Фото лежат в базе. Новые и удалённые применяются при сохранении замера.
  const [added, setAdded] = useState<string[]>([]);
  const [dropped, setDropped] = useState<string[]>([]);
  const photos = [...(stored ?? []).filter((p) => p.date === key && !dropped.includes(p.id)).map((p) => ({ id: p.id, uri: p.uri })), ...added.map((uri) => ({ id: uri, uri }))];
  const addPhoto = async (source: 'camera' | 'library') => {
    const uri = await pickPhoto(source);
    if (uri) setAdded((a) => [...a, uri]);
  };
  const removePhoto = (id: string) => (added.includes(id) ? setAdded((a) => a.filter((x) => x !== id)) : setDropped((d) => [...d, id]));
  // Прошлые значения подставлены: поменять нужно только то, что изменилось. Правки хранятся поверх них.
  const [edits, setEdits] = useState<Partial<Record<MeasureKey, number>>>({});
  const [saved, setSaved] = useState<number | null>(null);
  const prev = list ? lastValues(list, key) : {};
  const values: Partial<Record<MeasureKey, number>> = { ...(list ? lastValues(list) : {}), ...edits };

  const step = (k: MeasureKey, d: number) => setEdits((e) => ({ ...e, [k]: round(Math.max(0, (e[k] ?? values[k] ?? DEFAULTS[k]) + d), 1) }));

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
    const out: Record<string, number> = {};
    for (const r of MEASURE_ROWS) if (values[r.key] != null) out[r.key] = values[r.key]!;
    await saveMeasurement(key, out);
    await deletePhotos(dropped);
    await savePhotos(key, added);
    setAdded([]);
    setDropped([]);
    setSaved((await listMeasurements()).length);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page
      header={<Header title="Новый замер" subtitle={formatDayLower(key)} />}
      bottom={
        saved == null ? (
          <Button label="Сохранить замер" size="lg" fullWidth onPress={save} />
        ) : (
          <View style={styles.done} accessibilityRole="alert">
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                Замер сохранён
              </Text>
              <Text variant="caption" color="activityInk">
                {saved >= 12 ? '«Архитектор тела» получен' : `${saved} из 12 до «Архитектора тела»`}
              </Text>
            </View>
            <Button label="К графикам" size="sm" onPress={() => router.navigate('/progress')} />
          </View>
        )
      }
    >
      <Note>Утром натощак, раз в неделю в один и тот же день. Подставлены прошлые значения, поменяй то, что изменилось.</Note>
      <View style={styles.card}>
        {MEASURE_ROWS.map((r, i) => {
          const v = values[r.key];
          const p = prev[r.key];
          const d = v != null && p != null ? round(v - p, 1) : null;
          return (
            <View key={r.key} style={[styles.row, i < MEASURE_ROWS.length - 1 && styles.line]}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {r.name}
                </Text>
                <Text variant="caption" style={{ color: d != null && d < 0 ? colors.success : colors.muted }}>
                  {d == null ? (v == null ? 'не записано' : 'первый замер') : d === 0 ? 'как в прошлый раз' : `${d > 0 ? '+' : '−'}${formatNum(Math.abs(d))} ${r.unit} с прошлого замера`}
                </Text>
              </View>
              <StepButton kind="minus" size={40} label={`${r.name}: меньше`} onPress={() => step(r.key, -r.step)} />
              <NumberInline label={`${r.name}, ${r.unit}`} unit={r.unit} width={104} value={v ?? null} onValue={(n) => setEdits((e) => ({ ...e, [r.key]: round(n, 1) }))} />
              <StepButton kind="plus" size={40} label={`${r.name}: больше`} onPress={() => step(r.key, r.step)} />
            </View>
          );
        })}
      </View>

      <View style={styles.card} accessibilityLabel="Фото прогресса">
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Фото прогресса
          </Text>
          <View style={{ flexDirection: 'row', gap: space.xs }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Снять фото" onPress={() => addPhoto('camera')} style={styles.photoBtn}>
              <CameraIcon size={20} color={colors.ink} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Выбрать фото из галереи" onPress={() => addPhoto('library')} style={styles.photoBtn}>
              <ImageIcon size={20} color={colors.ink} />
            </Pressable>
          </View>
        </View>
        {photos.length ? (
          <View style={styles.thumbs}>
            {photos.map(({ id, uri }) => (
              <View key={id}>
                <Image source={{ uri }} style={styles.thumb} contentFit="cover" accessibilityLabel="Фото прогресса" />
                <Pressable accessibilityRole="button" accessibilityLabel="Убрать фото" onPress={() => removePhoto(id)} style={styles.thumbX}>
                  <XIcon size={12} color={colors.surface} weight="bold" />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="caption" color="muted" style={{ paddingBottom: space.xs }}>
          Фото хранится в базе данных на телефоне и входит в резервную копию.
        </Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: space.md, paddingVertical: space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 10 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  value: { textAlign: 'center', fontVariant: ['tabular-nums'], width: 84 },
  photoBtn: { backgroundColor: colors.bg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingBottom: space.xs },
  thumb: { backgroundColor: colors.line, borderRadius: radius.sm, width: 72, height: 96 },
  thumbX: { backgroundColor: colors.nav, borderRadius: radius.full, position: 'absolute', top: 4, right: 4, alignItems: 'center', justifyContent: 'center', width: 22, height: 22 },
  done: { backgroundColor: colors.successSoft, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 64, paddingVertical: space.sm, paddingLeft: space.md, paddingRight: space.sm },
});
