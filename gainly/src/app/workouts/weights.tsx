import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { loadWeights, MUSCLE_GROUPS } from '../../features/workouts/data';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatSigned, plural } from '../../shared/lib/format';
import type { Muscle } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { EmptyState } from '../../shared/ui/Blocks/blocks';
import { Sparkline } from '../../shared/ui/Charts/charts';
import { Chip } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

/** 4.9 Рабочие веса: рост по упражнениям за месяц. */
export default function Weights() {
  const { data } = useQuery(() => loadWeights());
  const [group, setGroup] = useState<Muscle | 'all'>('all');
  if (!data) return <Page header={<Header title="Рабочие веса" />}>{null}</Page>;
  const rows = data.rows.filter((r) => group === 'all' || r.exercise.muscle === group);
  const pct = data.avgGrowth;

  return (
    <Page header={<Header title="Рабочие веса" />}>
      {data.rows.length === 0 ? (
        <EmptyState title="Пока нет данных" text="После первых тренировок здесь появятся рабочие веса, рекорды и упражнения, где вес стоит на месте." />
      ) : (
        <>
          <View style={styles.hero} accessibilityLabel="Итог за месяц">
            <View>
              <Text variant="captionStrong" color="trainingInk">
                За {data.weeks} недели
              </Text>
              <Text style={{ fontFamily: 'Manrope_700Bold', fontSize: 36, lineHeight: 44, letterSpacing: -0.7 }}>
                {pct > 0 ? '+' : pct < 0 ? '−' : ''}
                {Math.abs(pct)}%
              </Text>
              <Text variant="caption" color="trainingInk">
                средний рост рабочих весов
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: space.xxs }}>
              <View style={styles.pill}>
                <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {data.records} {plural(data.records, ['рекорд', 'рекорда', 'рекордов'])}
                </Text>
              </View>
              {data.stalled > 0 ? (
                <View style={styles.pill}>
                  <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                    {data.stalled} {plural(data.stalled, ['упражнение стоит', 'упражнения стоят', 'упражнений стоят'])}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }} style={{ flexGrow: 0 }} accessibilityRole="tablist">
            {MUSCLE_GROUPS.filter((g) => g.id === 'all' || data.rows.some((r) => r.exercise.muscle === g.id)).map((g) => (
              <Chip key={g.id} label={g.label} role="tab" selected={group === g.id} height={36} onPress={() => setGroup(g.id)} />
            ))}
          </ScrollView>

          <View style={styles.list} accessibilityLabel="Упражнения">
            {rows.map((r, i) => (
              <Pressable key={r.exercise.id} accessibilityRole="button" accessibilityLabel={`${r.exercise.name}, ${r.current}`} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: r.exercise.id } })} style={[styles.row, i < rows.length - 1 && styles.line]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="bodySStrong">{r.exercise.name}</Text>
                  <Text variant="caption" color="muted">
                    {r.current}
                  </Text>
                </View>
                <Sparkline values={r.values} color={r.stalled || r.delta === 0 ? colors.disabled : colors.fat} />
                <Text variant="bodySStrong" style={{ textAlign: 'right', fontFamily: 'Manrope_700Bold', color: r.stalled || r.delta === 0 ? colors.muted : colors.success, width: 64 }}>
                  {r.stalled || r.delta === 0 ? 'стоит' : `${formatSigned(r.delta, 2).replace(',0', '')} кг`}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
            Вес меняется только в тренировке: введённые подходы сохраняются как история. ИИ берёт отсюда стартовые веса для плана.
          </Text>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.trainingSoft, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.md, paddingHorizontal: space.lg },
  pill: { backgroundColor: colors.surface, borderRadius: radius.full, paddingVertical: 4, paddingHorizontal: 10 },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.divider },
});
