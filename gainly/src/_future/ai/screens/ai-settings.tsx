import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { EyeIcon, EyeSlashIcon, SparkleIcon } from 'phosphor-react-native';
import { AiError, testConnection } from '../qwen';
import { getApiKey, setApiKey } from '../secrets';
import { setMeta } from '../../../shared/db/meta';
import { AI_META_KEY, AI_URLS, getAiSettings } from '../settings';
import type { AiRegion, AiSettings } from '../../../shared/db/types';
import { timeOf } from '../../../shared/lib/dates';
import { formatNumber } from '../../../shared/lib/format';
import { colors, fonts, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { Chip, Segmented, Switch } from '../../../shared/ui/controls/controls';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';

const MODELS = [
  ['qwen-plus', 'qwen-plus · баланс'],
  ['qwen-max', 'qwen-max · точнее'],
  ['qwen-turbo', 'qwen-turbo · быстрее'],
] as const;

type Phase = 'none' | 'ok' | 'checking' | 'error';

/** 5.4 ИИ-помощник Qwen: ключ, адрес, модель, что можно делать ИИ. */
export default function AiSettingsScreen() {
  const [ai, setAi] = useState<AiSettings | null>(null);
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<Phase>('none');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const [s, k] = await Promise.all([getAiSettings(), getApiKey()]);
      setAi(s);
      setKey(k);
      setPhase(k ? (s.lastCheck?.ok ? 'ok' : s.lastCheck ? 'error' : 'none') : 'none');
      if (s.lastCheck && !s.lastCheck.ok) setError(s.lastCheck.error ?? '');
    })();
  }, []);

  if (!ai) return <Page header={<Header title="ИИ-помощник" />}>{null}</Page>;

  const save = async (next: AiSettings) => {
    setAi(next);
    await setMeta(AI_META_KEY, next);
  };
  const patch = (p: Partial<AiSettings>) => save({ ...ai, ...p });

  const pickRegion = (region: AiRegion) => {
    // подставляем шаблон адреса региона, если адрес не меняли руками
    const stock = Object.values(AI_URLS) as string[];
    patch({ region, baseUrl: stock.includes(ai.baseUrl) || !ai.baseUrl.trim() ? AI_URLS[region] : ai.baseUrl });
  };

  const test = async () => {
    setPhase('checking');
    try {
      await setApiKey(key);
      const { ms } = await testConnection({ baseUrl: ai.baseUrl, apiKey: key, model: ai.model });
      await save({ ...ai, lastCheck: { ok: true, at: new Date().toISOString(), ms } });
      setPhase('ok');
    } catch (e) {
      const msg = e instanceof AiError ? e.message : 'Не удалось подключиться';
      await save({ ...ai, lastCheck: { ok: false, at: new Date().toISOString(), error: msg } });
      setError(msg);
      setPhase('error');
    }
  };

  const st =
    phase === 'ok'
      ? { bg: colors.successSoft, title: 'Qwen подключён', text: `${ai.model}${ai.lastCheck?.ms ? `, ответ за ${formatNumber(ai.lastCheck.ms / 1000, 1)} с` : ''}${ai.lastCheck ? `. Проверено ${new Date(ai.lastCheck.at).toDateString() === new Date().toDateString() ? 'сегодня' : 'ранее'} в ${timeOf(ai.lastCheck.at)}` : ''}` }
      : phase === 'checking'
        ? { bg: colors.foodSoft, title: 'Проверяю подключение', text: 'Отправляю короткий тестовый запрос' }
        : phase === 'error'
          ? { bg: colors.warningSoft, title: 'Не удалось подключиться', text: error || 'Проверь регион и ключ' }
          : { bg: colors.surface, title: 'Qwen не подключён', text: 'Добавь ключ и проверь подключение. Без ИИ план тоже можно собрать по шаблону' };

  const toggles: [keyof AiSettings['features'], string, string][] = [
    ['plan', 'План тренировок', 'Подбор и пересборка плана по анкете'],
    ['progression', 'Советы по весам', 'Когда прибавлять вес и когда делать разгрузку'],
  ];

  return (
    <Page header={<Header title="ИИ-помощник" />}>
      <View style={[styles.status, { backgroundColor: st.bg }]} accessibilityLiveRegion="polite">
        <View style={styles.statusIcon}>
          <SparkleIcon size={22} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {st.title}
          </Text>
          <Text variant="caption" color="inkSoft">
            {st.text}
          </Text>
        </View>
      </View>

      <View style={styles.card} accessibilityLabel="Подключение">
        <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          Подключение к Qwen
        </Text>
        <View style={{ gap: space.xs }}>
          <Text variant="caption" color="muted">
            Регион ключа
          </Text>
          <Segmented
            label="Регион"
            tone="bg"
            value={ai.region}
            onChange={pickRegion}
            options={[
              { value: 'sg', label: 'Сингапур' },
              { value: 'us', label: 'США' },
              { value: 'cn', label: 'Пекин' },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text variant="caption" color="muted">
            Адрес API (base URL)
          </Text>
          <TextInput accessibilityLabel="Адрес API" value={ai.baseUrl} onChangeText={(baseUrl) => patch({ baseUrl })} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={[styles.input, { fontSize: 13 }]} />
        </View>

        <View style={[styles.field, { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.xs }]}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="muted">
              API-ключ
            </Text>
            <TextInput accessibilityLabel="API-ключ" value={key} onChangeText={setKey} onBlur={() => setApiKey(key)} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} placeholder="sk-…" placeholderTextColor={colors.disabled} style={[styles.input, { fontSize: 14 }]} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Скрыть ключ' : 'Показать ключ'} onPress={() => setShow((v) => !v)} style={styles.eye}>
            {show ? <EyeSlashIcon size={18} color={colors.ink} /> : <EyeIcon size={18} color={colors.ink} />}
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text variant="caption" color="muted">
            Модель
          </Text>
          <TextInput accessibilityLabel="Модель" value={ai.model} onChangeText={(model) => patch({ model })} autoCapitalize="none" autoCorrect={false} style={[styles.input, { fontSize: 14 }]} />
        </View>
        <View style={styles.wrap}>
          {MODELS.map(([id, label]) => (
            <Chip key={id} label={label} height={32} selected={ai.model === id} selectedColor={colors.accent} onPress={() => patch({ model: id })} />
          ))}
        </View>

        <Button label={phase === 'checking' ? 'Проверяю…' : 'Проверить подключение'} fullWidth disabled={phase === 'checking' || !key.trim()} onPress={test} style={{ borderRadius: radius.md }} />
        <Text variant="caption" color="muted">
          Ключ создаётся в консоли Alibaba Cloud Model Studio и работает только в своём регионе. Он хранится в защищённом хранилище телефона и отправляется только в Qwen. В адресе замени {'<workspace>'} на ID своего рабочего пространства.
        </Text>
      </View>

      <View style={[styles.card, { paddingVertical: space.xxs }]} accessibilityLabel="Что делает ИИ">
        {toggles.map(([k, title, sub]) => (
          <View key={k} style={styles.toggle}>
            <View style={{ flex: 1 }}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {title}
              </Text>
              <Text variant="caption" color="muted">
                {sub}
              </Text>
            </View>
            <Switch label={title} value={ai.features[k]} onChange={(v) => patch({ features: { ...ai.features, [k]: v } })} />
          </View>
        ))}
        <Text variant="caption" color="muted" style={{ paddingVertical: space.sm }}>
          В Qwen уходят: цель, опыт, расписание, ограничения и рабочие веса. Не уходят: имя, вес тела, питание.
        </Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  status: { borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  statusIcon: { backgroundColor: colors.surface, borderRadius: 14, alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  field: { backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: space.xs },
  input: { fontFamily: fonts.semibold, color: colors.ink, minHeight: 24, padding: 0 },
  eye: { backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  toggle: { borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
});
