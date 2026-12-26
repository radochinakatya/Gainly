import { StyleSheet, View , Pressable } from 'react-native';
import { XIcon } from 'phosphor-react-native';
import { getRestSettings, META, setMeta } from '../../shared/db/meta';
import type { RestSettings } from '../../shared/db/types';
import { restFor } from '../../features/workouts/lib/training';
import { listExercises } from '../../features/workouts/repo';
import { useQuery } from '../../shared/hooks/useQuery';
import { compareRu } from '../../shared/lib/compareRu';
import { mmss } from '../../shared/lib/dates';
import { plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { StepButton, Switch } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

const clamp = (v: number) => Math.min(600, Math.max(15, v));

const DEFAULTS: { key: 'compound' | 'isolation' | 'between'; title: string; sub: string }[] = [
  { key: 'compound', title: 'Базовые упражнения', sub: 'между подходами: присед, тяги, жимы' },
  { key: 'isolation', title: 'Остальные упражнения', sub: 'между подходами: тренажёры, махи, пресс' },
  { key: 'between', title: 'Между упражнениями', sub: 'переход к следующему упражнению' },
];
const TOGGLES: { key: 'auto' | 'warn' | 'sound' | 'notify'; title: string; sub: string }[] = [
  { key: 'auto', title: 'Запускать сам после подхода', sub: 'Нажала «Подход выполнен», отсчёт пошёл' },
  { key: 'warn', title: 'Вибрация за 10 секунд', sub: 'Успеешь взять гриф и встать на место' },
  { key: 'sound', title: 'Звук в конце', sub: 'Тихий сигнал в уведомлении, если телефон не в руках' },
  { key: 'notify', title: 'Уведомление в свёрнутом виде', sub: 'Уведомление, когда отдых закончится' },
];

/** 5.6 Таймер отдыха: значения по умолчанию, свои для упражнений, поведение. */
export default function RestScreen() {
  const { data: rest } = useQuery(getRestSettings);
  const { data: exercises } = useQuery(listExercises);
  if (!rest || !exercises) return <Page header={<Header title="Таймер отдыха" />}>{null}</Page>;

  const save = (p: Partial<RestSettings>) => setMeta(META.rest, { ...rest, ...p });
  const squat = exercises.find((e) => e.id === 'ex-squat') ?? exercises.find((e) => e.compound);
  const custom = Object.entries(rest.custom)
    .map(([id, sec]) => ({ id, sec, name: exercises.find((e) => e.id === id)?.name ?? id }))
    .sort((a, b) => compareRu(a.name, b.name));

  return (
    <Page header={<Header title="Таймер отдыха" />}>
      <View style={styles.example}>
        <View style={{ gap: 2 }}>
          <Text variant="bodySStrong" color="trainingInk">
            Сейчас для {squat ? squat.name.split(' ')[0].toLowerCase() === 'присед' ? 'приседа' : squat.name.toLowerCase() : 'приседа'}
          </Text>
          <Text style={{ fontFamily: 'Manrope_700Bold', fontSize: 44, lineHeight: 44, letterSpacing: -1.3, fontVariant: ['tabular-nums'] }}>{squat ? mmss(restFor(squat, rest)) : mmss(rest.compound)}</Text>
        </View>
        <Text variant="caption" color="trainingInk" style={{ textAlign: 'right', maxWidth: 150 }}>
          Свой отдых упражнения важнее значений по умолчанию
        </Text>
      </View>

      <View style={styles.card} accessibilityLabel="По умолчанию">
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingTop: space.sm, paddingBottom: space.xxs }}>
          По умолчанию
        </Text>
        {DEFAULTS.map((d, i) => (
          <View key={d.key} style={[styles.row, i > 0 && styles.line]}>
            <View style={{ flex: 1 }}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {d.title}
              </Text>
              <Text variant="caption" color="muted">
                {d.sub}
              </Text>
            </View>
            <StepButton kind="minus" label={`${d.title}: меньше на 15 секунд`} onPress={() => save({ [d.key]: clamp(rest[d.key] - 15) })} />
            <Text variant="bodyStrong" style={styles.val}>
              {mmss(rest[d.key])}
            </Text>
            <StepButton kind="plus" label={`${d.title}: больше на 15 секунд`} onPress={() => save({ [d.key]: clamp(rest[d.key] + 15) })} />
          </View>
        ))}
      </View>

      <View style={styles.card} accessibilityLabel="Свои значения для упражнений">
        <View style={[styles.row, { justifyContent: 'space-between', paddingTop: space.sm, paddingBottom: space.xxs }]}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Свой отдых для упражнений
          </Text>
          <Text variant="caption" color="muted">
            {custom.length ? `${custom.length} ${plural(custom.length, ['упражнение', 'упражнения', 'упражнений'])}` : 'пока нет'}
          </Text>
        </View>
        {custom.map((c) => (
          <View key={c.id} style={[styles.row, styles.line, { gap: space.xs }]}>
            <Text variant="bodySStrong" style={{ flex: 1 }} numberOfLines={2}>
              {c.name}
            </Text>
            <StepButton kind="minus" size={32} label={`${c.name}: меньше`} onPress={() => save({ custom: { ...rest.custom, [c.id]: clamp(c.sec - 15) } })} />
            <Text variant="bodySStrong" style={[styles.val, { width: 40 }]}>
              {mmss(c.sec)}
            </Text>
            <StepButton kind="plus" size={32} label={`${c.name}: больше`} onPress={() => save({ custom: { ...rest.custom, [c.id]: clamp(c.sec + 15) } })} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Сбросить свой отдых для ${c.name}`} onPress={() => save({ custom: Object.fromEntries(Object.entries(rest.custom).filter(([id]) => id !== c.id)) })} style={styles.reset}>
              <XIcon size={16} color={colors.muted} />
            </Pressable>
          </View>
        ))}
        <Text variant="caption" color="muted" style={[styles.line, { paddingVertical: space.xs }]}>
          Добавляются сами, когда на тренировке меняешь таймер и нажимаешь «Запомнить». Ещё можно задать отдых в дне плана.
        </Text>
      </View>

      <View style={styles.card} accessibilityLabel="Поведение">
        {TOGGLES.map((t, i) => (
          <View key={t.key} style={[styles.row, i > 0 && styles.line, { paddingVertical: space.sm }]}>
            <View style={{ flex: 1 }}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {t.title}
              </Text>
              <Text variant="caption" color="muted">
                {t.sub}
              </Text>
            </View>
            <Switch label={t.title} value={rest[t.key]} onChange={(v) => save({ [t.key]: v })} />
          </View>
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  example: { backgroundColor: colors.training, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.md, paddingLeft: 20, paddingRight: space.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  val: { textAlign: 'center', fontFamily: 'Manrope_700Bold', fontVariant: ['tabular-nums'], width: 44 },
  reset: { alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
});
