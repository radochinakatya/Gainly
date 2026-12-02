import { router } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SparkleIcon } from 'phosphor-react-native';
import { getApiKey } from '../secrets';
import { getAiSettings } from '../settings';
import { MUSCLE_LABEL } from '../../../shared/db/seed/exercises';
import { useQuery } from '../../../shared/hooks/useQuery';
import { GOAL_TITLES } from '../../../features/profile/lib/calcNorm';
import { getProfile } from '../../../features/profile/repo';
import { usePlanDraft } from '../draft';
import type { Muscle } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { Chip } from '../../../shared/ui/controls/controls';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';

const FOCUS: Muscle[] = ['glutes', 'legs', 'back', 'shoulders', 'arms', 'core'];

/** 4.2 План от ИИ: анкета. */
export default function AiPlanSetup() {
  const { input, patch, generate } = usePlanDraft();
  const { data: profile } = useQuery(getProfile);
  const { data: ai } = useQuery(async () => ({ s: await getAiSettings(), key: await getApiKey() }));
  const connected = !!ai?.key && ai.s.features.plan;

  const groups: { key: 'experience' | 'daysPerWeek' | 'minutes' | 'place'; title: string; opts: { id: string | number; label: string }[] }[] = [
    { key: 'experience', title: 'Опыт в зале', opts: [{ id: 'new', label: 'Новичок' }, { id: '1y', label: 'До года' }, { id: '3y', label: '1–3 года' }, { id: 'pro', label: 'Больше 3 лет' }] },
    { key: 'daysPerWeek', title: 'Тренировок в неделю', opts: [2, 3, 4, 5].map((n) => ({ id: n, label: String(n) })) },
    { key: 'minutes', title: 'Длительность', opts: [45, 60, 75, 90].map((n) => ({ id: n, label: `${n} мин` })) },
    { key: 'place', title: 'Где тренируешься', opts: [{ id: 'gym', label: 'Зал' }, { id: 'home', label: 'Дом с гантелями' }] },
  ];

  const go = () => {
    void generate();
    router.push('/workouts/ai-result');
  };

  return (
    <Page
      gap={space.md}
      header={<Header title="План от ИИ" />}
      bottom={<Button label={connected ? 'Подобрать план' : 'Собрать план по шаблону'} icon={SparkleIcon} size="lg" fullWidth onPress={go} />}
    >
      <Pressable accessibilityRole="button" onPress={() => router.push('/settings/ai')} style={[styles.status, { backgroundColor: connected ? colors.successSoft : colors.warningSoft }]}>
        <View style={[styles.dot, { backgroundColor: connected ? colors.success : '#C77700' }]} />
        <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          {connected ? `Qwen подключён · ${ai!.s.model}` : 'Qwen не подключён: план соберу по шаблону'}
        </Text>
      </Pressable>

      <View style={styles.goal}>
        <View>
          <Text variant="caption" color="muted">
            Цель из профиля
          </Text>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {GOAL_TITLES[profile?.goal ?? input.goal]}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} hitSlop={8}>
          <Text variant="bodySStrong" color="muted">
            Изменить
          </Text>
        </Pressable>
      </View>

      {groups.map((g) => (
        <View key={g.key} style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel={g.title}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingHorizontal: space.xxs }}>
            {g.title}
          </Text>
          <View style={styles.wrap}>
            {g.opts.map((o) => (
              <Chip key={o.id} role="radio" label={o.label} selected={input[g.key] === o.id} onPress={() => patch({ [g.key]: o.id } as Partial<typeof input>)} />
            ))}
          </View>
        </View>
      ))}

      <View style={{ gap: space.xs }}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingHorizontal: space.xxs }}>
          На что сделать упор
        </Text>
        <View style={styles.wrap}>
          {FOCUS.map((m) => {
            const on = input.focus.includes(m);
            return <Chip key={m} label={MUSCLE_LABEL[m]} selected={on} selectedColor={colors.accent} onPress={() => patch({ focus: on ? input.focus.filter((x) => x !== m) : [...input.focus, m] })} />;
          })}
        </View>
      </View>

      <View style={styles.limits}>
        <Text variant="caption" color="muted">
          Ограничения и пожелания
        </Text>
        <TextInput
          accessibilityLabel="Ограничения и пожелания"
          value={input.limits}
          onChangeText={(limits) => patch({ limits })}
          multiline
          numberOfLines={2}
          placeholder="Например, болит колено, нет станка Смита"
          placeholderTextColor={colors.disabled}
          style={styles.textarea}
        />
      </View>

      <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
        ИИ учтёт твои рабочие веса за последние 8 недель и подберёт стартовые веса для новых упражнений. В Qwen уходят только цель, опыт, расписание, ограничения и веса.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  status: { borderRadius: radius.full, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: space.sm },
  dot: { borderRadius: radius.full, width: 8, height: 8 },
  goal: { backgroundColor: colors.surface, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm, paddingHorizontal: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  limits: { backgroundColor: colors.surface, borderRadius: radius.md, gap: 2, paddingHorizontal: space.md, paddingVertical: space.xs },
  textarea: { fontFamily: 'Manrope_400Regular', fontSize: 14, textAlignVertical: 'top', color: colors.ink, minHeight: 44, padding: 0 },
});
