import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowClockwiseIcon, BarbellIcon, BellIcon, BookOpenIcon, CaretRightIcon, CheckIcon, DownloadSimpleIcon, FootprintsIcon, ListBulletsIcon, TimerIcon, UserIcon } from 'phosphor-react-native';
import { currentAppVersion } from '../../features/update/install';
import { loadHabits } from '../../features/habits/data';
import { NormShiftCard } from '../../features/profile/components/NormShiftCard';
import { LifestyleFields } from '../../features/profile/components/LifestyleFields';
import { ageFromBirthYear, bmiOf, DEFAULT_DEFICIT, DEFAULT_LIFESTYLE, DEFICIT_OPTIONS, allowedDeficits, effectiveDeficit, fiberNorm, goalHint, GOAL_SHORT, lifestyleSummary } from '../../features/profile/lib/calcNorm';
import { LIMITS } from '../../features/profile/onboarding';
import { getProfile, latestWeight, normFor, saveProfile, saveProfileRecalc } from '../../features/profile/repo';
import { getAppSettings, getRestSettings, META, setMeta } from '../../shared/db/meta';
import type { Goal, Lifestyle, Macros, Profile } from '../../shared/db/types';
import { useQuery } from '../../shared/hooks/useQuery';
import { dayKey, diffDays, formatDate, mmss, today } from '../../shared/lib/dates';
import { formatNumber, plural } from '../../shared/lib/format';
import { syncReminders } from '../../shared/lib/notifications';
import { colors, radius, space } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/BottomSheet/BottomSheet';
import { Button } from '../../shared/ui/Button';
import { IconTile, QueryError } from '../../shared/ui/Blocks/blocks';
import { Chip, Segmented, Switch } from '../../shared/ui/controls/controls';
import { NumberField, TextField } from '../../shared/ui/fields/TextField';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const GOALS: Goal[] = ['cut', 'maintain', 'recomp', 'bulk'];

/** 5.3 Профиль и настройки. */
export default function Settings() {
  const { manual } = useLocalSearchParams<{ manual?: string }>();
  const { data, error, reload } = useQuery(async () => {
    const [profile, weight, rest, app, habits] = await Promise.all([getProfile(), latestWeight(), getRestSettings(), getAppSettings(), loadHabits()]);
    return { profile, weight, rest, app, habits };
  });
  const [sheet, setSheet] = useState<null | 'profile' | 'activity' | 'manual'>(manual === '1' ? 'manual' : null);
  const [normOpen, setNormOpen] = useState(false);
  const toast = useToast((s) => s.show);

  if (error && !data?.profile) return <QueryError message={error} onRetry={reload} />;
  if (!data?.profile) return <Page header={<Header title="Профиль" />}>{null}</Page>;
  const { profile, rest, app, habits } = data;
  const weight = data.weight ?? 60;
  const age = ageFromBirthYear(profile.birthYear);
  const norm = normFor(profile, weight);
  const days = diffDays(dayKey(new Date(profile.createdAt)), today()) + 1;
  const lifestyle = profile.lifestyle ?? DEFAULT_LIFESTYLE;
  const bmi = bmiOf(weight, profile.heightCm);
  const habitNames = ['Вода', 'шаги', ...habits.rows.filter((r) => !r.builtin).map((r) => r.habit.name.toLowerCase())].slice(0, 4).join(', ');

  const setGoal = async (goal: Goal) => {
    await saveProfileRecalc({ ...profile, goal, normOverride: undefined });
    toast({ message: 'Норма пересчитана', sub: `Цель: ${GOAL_SHORT[goal].toLowerCase()}`, tone: 'ink' });
  };
  const remind = async (v: boolean) => {
    await setMeta(META.app, { ...app, remindEvening: v });
    await syncReminders({ remindEvening: v, remindBackup: app.remindBackup });
  };
  const compact = async (v: boolean) => {
    await setMeta(META.app, { ...app, compactLists: v });
  };

  const tile = (label: string, value: string, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Изменить`} onPress={onPress} style={styles.param}>
      <Text variant="caption" color="muted">
        {label}
      </Text>
      <Text variant="h3">{value}</Text>
    </Pressable>
  );

  return (
    <Page gap={space.md} header={<Header title="Профиль" />}>
      <View style={styles.me} accessibilityLabel="Обо мне">
        <View style={styles.avatar}>
          <UserIcon size={30} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="h2">{profile.name}</Text>
          <Text variant="bodyS" color="muted">
            С нами {days} {plural(days, ['день', 'дня', 'дней'])}, серия {habits.streak}
          </Text>
        </View>
        <Button label="Изменить" variant="secondary" size="sm" onPress={() => setSheet('profile')} />
      </View>

      <View style={styles.params} accessibilityLabel="Параметры">
        {tile('Вес', `${formatNumber(weight, 1)} кг`, () => router.push('/measure'))}
        {tile('Рост', `${profile.heightCm} см`, () => setSheet('profile'))}
        {tile('Возраст', `${age} ${plural(age, ['год', 'года', 'лет'])}`, () => setSheet('profile'))}
      </View>

      <NormShiftCard />

      <View style={styles.goalCard} accessibilityLabel="Цель и норма">
        <View accessibilityRole="radiogroup" accessibilityLabel="Цель" style={styles.goalGrid}>
          {GOALS.map((g) => {
            const on = g === profile.goal;
            return (
              <Pressable key={g} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setGoal(g)} style={[styles.goalBtn, { backgroundColor: on ? colors.ink : colors.accentSoft }]}>
                <Text variant="bodySStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? colors.surface : colors.ink }}>
                  {GOAL_SHORT[g]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {profile.goal === 'cut' ? (
          <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel="Дефицит калорий">
            <Text variant="caption" color="accentInk">
              Дефицит калорий
            </Text>
            <View style={styles.goalGrid}>
              {DEFICIT_OPTIONS.map((d) => (
                <Chip key={d} role="radio" label={`−${d}%`} height={36} selected={effectiveDeficit(bmi, profile.deficit ?? DEFAULT_DEFICIT) === d} onPress={() => allowedDeficits(bmi).includes(d) && saveProfileRecalc({ ...profile, deficit: d, normOverride: undefined })} style={{ opacity: allowedDeficits(bmi).includes(d) ? 1 : 0.4, flex: 1 }} />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.normRow}>
          <View>
            <Text variant="captionStrong" color="accentInk">
              Норма на день{profile.normOverride ? ' (вручную)' : ''}
            </Text>
            <Text style={{ fontFamily: 'Manrope_700Bold', fontSize: 36, lineHeight: 44, letterSpacing: -0.7 }}>{formatNumber(norm.kcal)} ккал</Text>
          </View>
          {profile.normOverride ? (
            <Text variant="caption" color="accentInk" style={{ textAlign: 'right' }}>
              задана вручную
            </Text>
          ) : (
            <Text variant="caption" color="accentInk" style={{ textAlign: 'right' }}>
              {goalHint(profile.goal, profile.deficit, bmi)}
            </Text>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={normOpen ? 'Скрыть белки, жиры и углеводы' : 'Показать белки, жиры и углеводы'} onPress={() => setNormOpen((v) => !v)}>
          <Text variant="captionStrong" color="accentInk">
            {normOpen ? 'Скрыть БЖУ' : 'Белки, жиры и клетчатка'}
          </Text>
        </Pressable>
        {normOpen ? (
          <>
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              {(
                [
                  ['Белки', norm.protein],
                  ['Жиры', norm.fat],
                  ['Углеводы', norm.carbs],
                ] as const
              ).map(([l, v]) => (
                <View key={l} style={styles.macro}>
                  <Text variant="caption" color="accentInk" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {l}
                  </Text>
                  <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                    {v} г
                  </Text>
                </View>
              ))}
            </View>
            <Text variant="caption" color="accentInk">
              Клетчатка: от <Text variant="captionStrong">{fiberNorm(norm.kcal)} г</Text> в день, 14 г на каждые 1 000 ккал
            </Text>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <Button label="Задать вручную" size="sm" onPress={() => setSheet('manual')} />
          {profile.normOverride ? <Button label="Вернуть расчёт" size="sm" variant="secondary" onPress={() => saveProfileRecalc({ ...profile, normOverride: undefined })} /> : null}
        </View>
      </View>

      <View style={styles.list} accessibilityLabel="Настройки">
        <Row icon={BarbellIcon} bg={colors.trainingSoft} title="Активность" sub={lifestyleSummary(lifestyle)} onPress={() => setSheet('activity')} />
        <Row icon={TimerIcon} bg={colors.trainingSoft} title="Таймер отдыха" sub={`${mmss(rest.compound)} базовые, ${mmss(rest.isolation)} остальные, ${mmss(rest.between)} между`} onPress={() => router.push('/settings/rest')} />
        <Row icon={CheckIcon} bg={colors.activitySoft} title="Привычки" sub={habitNames} onPress={() => router.push('/habits')} />
        <Row
          icon={FootprintsIcon}
          bg={colors.activitySoft}
          title="Шаги"
          sub={(app.stepsSource ?? 'manual') === 'samsung' ? 'Берутся из Samsung Health' : app.stepsSource === 'sensor' ? 'Считает шагомер телефона' : 'Вручную. Подключить Samsung Health или шагомер'}
          subColor={(app.stepsSource ?? 'manual') !== 'manual' ? 'success' : 'muted'}
          onPress={() => router.push('/settings/steps')}
        />
        <View style={styles.row}>
          <IconTile icon={BellIcon} bg={colors.bodySoft} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Вечернее напоминание</Text>
            <Text variant="caption" color="muted">
              {app.remindEvening ? 'Каждый день в 21:00' : 'Выключено'}
            </Text>
          </View>
          <Switch value={app.remindEvening} onChange={remind} label="Вечернее напоминание" />
        </View>
        <Row icon={DownloadSimpleIcon} bg={colors.waterSoft} title="Мои данные" sub={app.lastBackupAt ? `Резервная копия от ${formatDate(dayKey(new Date(app.lastBackupAt)))}` : 'Резервной копии ещё нет'} onPress={() => router.push('/settings/data')} />
        <Row icon={ArrowClockwiseIcon} bg={colors.bodySoft} title="Обновление" sub="Проверить и поставить новый релиз с GitHub" onPress={() => router.push('/settings/update')} />
        <Row icon={DownloadSimpleIcon} bg={colors.foodSoft} title="FatSecret" sub="Ключи поиска продуктов хранятся только на телефоне" onPress={() => router.push('/settings/fatsecret')} />
        <View style={styles.row}>
          <IconTile icon={ListBulletsIcon} bg={colors.foodSoft} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Компактные списки</Text>
            <Text variant="caption" color="muted">
              Короче строки продуктов и упражнений
            </Text>
          </View>
          <Switch value={!!app.compactLists} onChange={compact} label="Компактные списки" />
        </View>
        <Row icon={BookOpenIcon} bg={colors.bodySoft} title="Как пользоваться" sub="Короткое руководство" onPress={() => router.push('/settings/guide')} />
        <Row icon={BookOpenIcon} bg={colors.activitySoft} title={`Версия ${currentAppVersion()}`} sub="Что нового" onPress={() => router.push('/settings/changelog')} />
      </View>

      {sheet === 'profile' ? <ProfileSheet profile={profile} onClose={() => setSheet(null)} /> : null}
      {sheet === 'activity' ? <ActivitySheet profile={profile} onClose={() => setSheet(null)} /> : null}
      {sheet === 'manual' ? <ManualSheet profile={profile} current={norm} onClose={() => setSheet(null)} /> : null}
    </Page>
  );
}

function Row({ icon, bg, title, sub, subColor = 'muted', onPress }: { icon: React.ComponentProps<typeof IconTile>['icon']; bg: string; title: string; sub: string; subColor?: 'muted' | 'success'; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress} style={styles.row}>
      <IconTile icon={icon} bg={bg} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color={subColor} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      <CaretRightIcon size={18} color={colors.muted} />
    </Pressable>
  );
}

function ProfileSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [name, setName] = useState(profile.name);
  const [sex, setSex] = useState(profile.sex);
  const [year, setYear] = useState<number | null>(profile.birthYear);
  const [height, setHeight] = useState<number | null>(profile.heightCm);
  const [error, setError] = useState<string | undefined>();
  const save = async () => {
    const y = new Date().getFullYear();
    if (!name.trim()) return setError('Напиши имя');
    if (!year || year < y - LIMITS.age[1] || year > y - LIMITS.age[0]) return setError(`Возраст от ${LIMITS.age[0]} до ${LIMITS.age[1]} лет`);
    if (!height || height < LIMITS.height[0] || height > LIMITS.height[1]) return setError(`Рост от ${LIMITS.height[0]} до ${LIMITS.height[1]} см`);
    const next = { ...profile, name: name.trim(), sex, birthYear: Math.round(year), heightCm: height };
    const changed = sex !== profile.sex || next.birthYear !== profile.birthYear || height !== profile.heightCm;
    await (changed ? saveProfileRecalc(next) : saveProfile(next));
    onClose();
  };
  return (
    <BottomSheet visible onClose={onClose} title="Обо мне">
      <TextField label="Как к тебе обращаться" value={name} onChangeText={setName} big />
      <Segmented label="Пол" height={44} value={sex} onChange={setSex} options={[{ value: 'f', label: 'Женский' }, { value: 'm', label: 'Мужской' }]} />
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        <NumberField label="Год рождения" big style={{ flex: 1 }} value={year} onValue={setYear} maxLength={4} />
        <NumberField label="Рост, см" big style={{ flex: 1 }} value={height} onValue={setHeight} maxLength={5} />
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      <Text variant="caption" color="muted">
        Вес меняется в замерах: так остаётся история.
      </Text>
      <Button label="Сохранить" size="lg" fullWidth onPress={save} />
    </BottomSheet>
  );
}

/** Образ жизни: те же вопросы, что в онбординге. Каждый ответ сразу пересчитывает норму. */
function ActivitySheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const lifestyle = profile.lifestyle ?? DEFAULT_LIFESTYLE;
  return (
    <BottomSheet visible onClose={onClose} title="Активность">
      <LifestyleFields value={lifestyle} onChange={(patch: Partial<Lifestyle>) => saveProfileRecalc({ ...profile, lifestyle: { ...lifestyle, ...patch }, normOverride: undefined })} />
      <Text variant="caption" color="muted">
        Норма пересчитывается сразу. Если задана вручную, она сбросится на расчётную.
      </Text>
      <Button label="Готово" size="lg" fullWidth onPress={onClose} />
    </BottomSheet>
  );
}

function ManualSheet({ profile, current, onClose }: { profile: Profile; current: Macros; onClose: () => void }) {
  const [kcal, setKcal] = useState<number | null>(current.kcal);
  const [p, setP] = useState<number | null>(current.protein);
  const [f, setF] = useState<number | null>(current.fat);
  const [c, setC] = useState<number | null>(current.carbs);
  const [error, setError] = useState<string | undefined>();
  const calc = Math.round((p ?? 0) * 4 + (f ?? 0) * 9 + (c ?? 0) * 4);
  const save = async () => {
    if (!kcal || kcal < 800 || kcal > 6000) return setError('Калории: от 800 до 6 000');
    if (p == null || f == null || c == null) return setError('Заполни белки, жиры и углеводы');
    await saveProfile({ ...profile, normOverride: { kcal: Math.round(kcal), protein: Math.round(p), fat: Math.round(f), carbs: Math.round(c) } });
    onClose();
  };
  return (
    <BottomSheet visible onClose={onClose} title="Норма вручную">
      <NumberField label="Калории" tone="foodSoft" big value={kcal} onValue={setKcal} suffix="ккал" />
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        <NumberField label="Белки, г" big style={{ flex: 1 }} value={p} onValue={setP} />
        <NumberField label="Жиры, г" big style={{ flex: 1 }} value={f} onValue={setF} />
        <NumberField label="Углев., г" big style={{ flex: 1 }} value={c} onValue={setC} />
      </View>
      <Text variant="caption" color="muted">
        По БЖУ получается {formatNumber(calc)} ккал{kcal ? `, разница ${formatNumber(Math.abs(calc - kcal))}` : ''}. Клетчатка пересчитается от калорий.
      </Text>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      <Button label="Сохранить норму" size="lg" fullWidth onPress={save} />
      <Button label="Вернуть расчёт" variant="ghost" fullWidth onPress={async () => { await saveProfileRecalc({ ...profile, normOverride: undefined }); onClose(); }} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { backgroundColor: colors.food, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 64, height: 64 },
  params: { flexDirection: 'row', gap: space.xs },
  param: { backgroundColor: colors.surface, borderRadius: radius.md, flex: 1, padding: space.sm },
  goalCard: { backgroundColor: colors.hint, borderRadius: radius.xl, gap: space.md, padding: space.md },
  normRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  macro: { backgroundColor: colors.accentSoft, borderRadius: radius.sm, flex: 1, paddingVertical: space.xs, paddingHorizontal: space.sm },
  list: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, padding: space.xs },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  goalBtn: { borderRadius: radius.full, flexGrow: 1, alignItems: 'center', justifyContent: 'center', width: '48.5%', height: 44, paddingHorizontal: space.xs },
  act: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: 14 },
  radio: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', width: 20, height: 20 },
  dot: { backgroundColor: colors.ink, borderRadius: radius.full, width: 10, height: 10 },
});
