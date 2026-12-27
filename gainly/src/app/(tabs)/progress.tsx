import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View , ScrollView } from 'react-native';
import { BarbellIcon, CheckIcon, FireIcon, ScalesIcon, TrendUpIcon, UserIcon } from 'phosphor-react-native';
import { Image } from 'expo-image';
import { buildAchievements, loadAchievements, loadBody, loadMonth, loadWeek, monthDiffers, type Achievement } from '../../features/progress/data';
import { deletePhotos, listPhotos, restorePhoto, type StoredPhoto } from '../../features/progress/photos';
import { planWeekIndex } from '../../features/workouts/lib/training';
import { getActivePlan } from '../../features/workouts/repo';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, WEEKDAY_SHORT , today } from '../../shared/lib/dates';
import { formatNum, formatNumber, formatSigned, plural } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Bar, EmptyState } from '../../shared/ui/Blocks/blocks';
import { LineChart } from '../../shared/ui/Charts/charts';
import { Button } from '../../shared/ui/Button';
import { Segmented } from '../../shared/ui/controls/controls';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Screen } from '../../shared/ui/Screen';
import { useToast } from '../../shared/ui/Toast/Toast';
import { Text } from '../../shared/ui/Text';

type Tab = 'week' | 'body' | 'ach';
const ICONS = { fire: FireIcon, barbell: BarbellIcon, trend: TrendUpIcon, scales: ScalesIcon } as const;

/** 5.1 Прогресс: неделя, замеры, достижения. */
export default function Progress() {
  const [tab, setTab] = useState<Tab>('week');
  const { data: plan } = useQuery(getActivePlan);
  const subtitle = plan ? `Неделя ${planWeekIndex(plan, today()) + 1} плана` : 'Твои цифры за неделю';

  return (
    <Screen contentContainerStyle={{ gap: space.md }}>
      <View style={styles.head}>
        <View>
          <Text variant="h1" accessibilityRole="header">
            Прогресс
          </Text>
          <Text variant="bodyS" color="muted" style={{ fontFamily: 'Manrope_500Medium' }}>
            {subtitle}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Профиль и настройки" onPress={() => router.push('/settings')} style={styles.avatar}>
          <UserIcon size={24} color={colors.ink} />
        </Pressable>
      </View>

      <Segmented
        label="Разделы прогресса"
        value={tab}
        onChange={setTab}
        height={40}
        options={[
          { value: 'week', label: 'Неделя' },
          { value: 'body', label: 'Замеры' },
          { value: 'ach', label: 'Достижения' },
        ]}
      />
      {tab === 'week' ? <WeekTab /> : tab === 'body' ? <BodyTab /> : <AchTab />}
    </Screen>
  );
}

function WeekTab() {
  const { data: s } = useQuery(() => loadWeek());
  const { data: month } = useQuery(() => loadMonth());
  if (!s) return null;
  const maxK = Math.max(s.norm.kcal * 1.185, ...s.days.map((d) => d.kcal));
  const H = 128;
  const px = (k: number) => Math.max(8, (k / maxK) * H);
  const normY = (s.norm.kcal / maxK) * H;
  const todayIdx = s.days.findIndex((d) => d.isToday);

  return (
    <>
      <View style={styles.card} accessibilityLabel="Калории за неделю">
        <View>
          <Text variant="caption" color="muted">
            {formatDate(s.start)} – {formatDate(s.end)}
          </Text>
          <Text variant="h2">
            {s.logged === 0 ? 'Пока нет записей о питании' : `${s.inNorm} ${plural(s.inNorm, ['день', 'дня', 'дней'])} из ${s.logged} в норме калорий`}
          </Text>
        </View>
        <View style={{ height: H }} accessibilityRole="image" accessibilityLabel={`Калории по дням, норма ${formatNumber(s.norm.kcal)}`}>
          <View style={[styles.normLine, { bottom: normY }]} />
          <Text variant="caption" color="muted" style={[styles.normLabel, { bottom: normY + 2 }]}>
            {formatNumber(s.norm.kcal)}
          </Text>
          <View style={styles.bars}>
            {s.days.map((d) => (
              <View key={d.date} style={{ flex: 1, justifyContent: 'flex-end' }}>
                <View
                  style={{
                    backgroundColor: !d.has ? colors.line : d.isToday ? colors.foodSoft : colors.food,
                    borderRadius: radius.xs,
                    height: d.has ? px(d.kcal) : 8,
                    ...(d.has && d.isToday ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#E0B84A' } : null),
                  }}
                />
              </View>
            ))}
          </View>
        </View>
        <View style={styles.bars}>
          {WEEKDAY_SHORT.map((l, i) => (
            <Text key={l} variant={i === todayIdx ? 'captionStrong' : 'caption'} color={i === todayIdx ? 'ink' : 'muted'} style={{ textAlign: 'center', fontFamily: i === todayIdx ? 'Manrope_700Bold' : undefined, flex: 1 }}>
              {l}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.grid}>
        <Tile bg="trainingSoft" ink="trainingInk" label="Тренировки" value={s.workoutsPlanned ? `${s.workoutsDone} из ${s.workoutsPlanned}` : String(s.workoutsDone)} sub={s.nextWorkout ?? (s.workoutsPlanned ? '' : 'плана пока нет')} />
        <Tile bg="bodySoft" ink="bodyInk" label="Рабочие веса" value={`${s.weightGrowth > 0 ? '+' : s.weightGrowth < 0 ? '−' : ''}${Math.abs(s.weightGrowth)}%`} sub={`за месяц, ${s.records} ${plural(s.records, ['рекорд', 'рекорда', 'рекордов'])}`} onPress={() => router.push('/workouts/weights')} />
        <Tile bg="waterSoft" ink="waterInk" label="Белок в норме" value={`${s.proteinDays} из ${Math.max(s.days.filter((d) => d.has && !d.isToday).length, s.proteinDays)} ${plural(Math.max(s.days.filter((d) => d.has && !d.isToday).length, 1), ['дня', 'дней', 'дней'])}`} sub={`норма ${s.norm.protein} г в день`} />
        <Tile bg="activitySoft" ink="activityInk" label="Шаги в день" value={s.stepsAvg ? formatNumber(s.stepsAvg) : '—'} sub={s.stepsAvg ? `${s.stepsDelta >= 0 ? '+' : '−'}${formatNumber(Math.abs(s.stepsDelta))} к прошлой неделе` : 'нет данных'} />
      </View>
      {month && monthDiffers(s, month) ? (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
          За месяц: {month.inNorm} из {month.logged} {plural(month.logged || 1, ['дня', 'дней', 'дней'])} в норме, белок {month.proteinDays} {plural(month.proteinDays || 1, ['день', 'дня', 'дней'])}, тренировок {month.workoutsDone}
          {month.stepsAvg ? `, шаги ${formatNumber(month.stepsAvg)}` : ''}
        </Text>
      ) : null}
    </>
  );
}

function Tile({ bg, ink, label, value, sub, onPress }: { bg: 'trainingSoft' | 'bodySoft' | 'waterSoft' | 'activitySoft'; ink: 'trainingInk' | 'bodyInk' | 'waterInk' | 'activityInk'; label: string; value: string; sub: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'summary'} accessibilityLabel={`${label}: ${value}. ${sub}`} disabled={!onPress} onPress={onPress} style={[styles.tile, { backgroundColor: colors[bg] }]}>
      <Text variant="caption" color={ink}>
        {label}
      </Text>
      <Text style={{ fontFamily: 'Manrope_700Bold', fontSize: 24, lineHeight: 32 }}>{value}</Text>
      <Text variant="caption" color={ink}>
        {sub}
      </Text>
    </Pressable>
  );
}

function BodyTab() {
  const { data: b } = useQuery(() => loadBody());
  const { data: photos } = useQuery(() => listPhotos(12));
  const [open, setOpen] = useState<StoredPhoto | null>(null);
  const toast = useToast((t) => t.show);
  const removePhoto = async (p: StoredPhoto) => {
    setOpen(null);
    await deletePhotos([p.id]);
    toast({ message: 'Фото удалено', sub: formatDate(p.date), action: { label: 'Вернуть', run: () => void restorePhoto(p) } });
  };
  if (!b) return null;
  const vals = b.weights.map((w) => w.value);
  return (
    <>
      {b.latest ? (
        <View style={styles.card} accessibilityLabel="Вес">
          <View style={styles.rowBetween}>
            <View>
              <Text variant="caption" color="muted">
                Вес, {formatDate(b.latest.date)}
              </Text>
              <Text style={{ fontFamily: 'Manrope_700Bold', fontSize: 36, lineHeight: 44, letterSpacing: -0.7 }}>{formatNum(b.latest.value)} кг</Text>
            </View>
            {b.monthDelta != null ? (
              <View style={[styles.badge, { backgroundColor: b.monthDelta <= 0 ? colors.successSoft : colors.warningSoft }]}>
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  {formatSigned(b.monthDelta)} за месяц
                </Text>
              </View>
            ) : null}
          </View>
          {vals.length > 1 ? <LineChart values={vals} unit="кг" color={colors.accent} dots label="Вес по замерам" height={110} niceStep={1} /> : <Text variant="bodyS" color="muted">График появится после второго замера</Text>}
        </View>
      ) : (
        <View style={styles.card}>
          <EmptyState icon={ScalesIcon} title="Замеров пока нет" text="Взвесься и запиши обхваты: график и изменения за месяц появятся сами." />
        </View>
      )}

      {b.circ.length ? (
        <View style={[styles.card, { paddingVertical: space.xs }]} accessibilityLabel="Обхваты">
          {b.circ.map((c, i) => (
            <View key={c.key} style={[styles.rowBetween, { paddingVertical: 12 }, i > 0 && styles.line]}>
              <Text variant="body" color="muted">
                {c.name}
              </Text>
              <Text variant="body" style={{ fontFamily: 'Manrope_700Bold' }}>
                {formatNum(c.value)} см{' '}
                {c.delta != null ? (
                  <Text variant="caption" style={{ color: c.delta < 0 ? colors.success : colors.muted }}>
                    {c.delta === 0 ? 'без изменений' : formatSigned(c.delta)}
                  </Text>
                ) : null}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {photos?.length ? (
        <View style={styles.card} accessibilityLabel="Фото прогресса">
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Фото прогресса
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
            {photos.slice(0, 12).map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Открыть фото от ${formatDate(p.date)}`} onPress={() => setOpen(p)} style={{ gap: 4 }}>
                <Image source={{ uri: p.uri }} style={{ backgroundColor: colors.line, borderRadius: radius.sm, width: 84, height: 112 }} contentFit="cover" accessibilityLabel={`Фото от ${formatDate(p.date)}`} />
                <Text variant="caption" color="muted">
                  {formatDate(p.date)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <BottomSheet visible={!!open} onClose={() => setOpen(null)} title={open ? `Фото от ${formatDate(open.date)}` : undefined}>
        {open ? (
          <View style={{ gap: space.sm }}>
            <Image source={{ uri: open.uri }} style={{ backgroundColor: colors.line, borderRadius: radius.md, width: '100%', aspectRatio: 3 / 4, maxHeight: 420 }} contentFit="contain" accessibilityLabel={`Фото от ${formatDate(open.date)}`} />
            <Button label="Удалить фото" variant="danger" fullWidth onPress={() => removePhoto(open)} />
          </View>
        ) : null}
      </BottomSheet>
      <Button label="Добавить замер за эту неделю" size="lg" fullWidth onPress={() => router.push('/measure')} style={{ height: 56 }} />
    </>
  );
}

function AchTab() {
  const { data } = useQuery(() => loadAchievements());
  const res = data ?? buildAchievements({ activeDays30: 0, workouts: 0, records: 0, measurements: 0, proteinStreak: 0 });
  return (
    <>
      <View style={styles.grid}>
        {res.cards.map((c) => (
          <AchCard key={c.id} c={c} />
        ))}
      </View>
      <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: space.sm }]}>
        <View style={styles.okDot}>
          <CheckIcon size={20} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {res.earned.length ? `Получено ${res.earned.length} ${plural(res.earned.length, ['достижение', 'достижения', 'достижений'])}` : 'Пока без достижений'}
          </Text>
          <Text variant="caption" color="muted">
            {res.earned.length ? res.earned.map((e) => `«${e}»`).join(', ') : 'Первая тренировка или замер откроют первое'}
          </Text>
        </View>
      </View>
    </>
  );
}

function AchCard({ c }: { c: Achievement }) {
  const Icon = ICONS[c.icon];
  const bg = c.tint === 'pink' ? colors.pink : colors[c.tint];
  return (
    <View style={[styles.ach, { backgroundColor: bg }]} accessibilityLabel={`${c.title}: ${c.value} ${c.unit}`}>
      <Icon size={28} color={colors.ink} />
      <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
        {c.title}
      </Text>
      <Text variant="caption" color={c.ink}>
        {c.value} {c.unit}
      </Text>
      <Bar value={c.value} max={c.goal} color={colors.ink} track={colors.surface} height={6} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatar: { backgroundColor: colors.food, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 48, height: 48 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  bars: { flexDirection: 'row', gap: space.xs, ...({ alignItems: 'flex-end', flex: 0 } as object) },
  normLine: { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#B9AE9F', position: 'absolute', left: 0, right: 0 },
  normLabel: { backgroundColor: colors.surface, position: 'absolute', right: 0, zIndex: 2, paddingLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tile: { borderRadius: radius.xl, flexGrow: 1, gap: space.xxs, width: '48.6%', padding: space.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { borderRadius: radius.full, paddingVertical: 4, paddingHorizontal: space.sm },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  ach: { borderRadius: radius.xl, flexGrow: 1, gap: space.xs, width: '48.6%', padding: space.md },
  okDot: { backgroundColor: colors.successSoft, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
});
