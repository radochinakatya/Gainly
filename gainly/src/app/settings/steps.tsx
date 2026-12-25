import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useQuery } from '../../shared/hooks/useQuery';
import { getAppSettings } from '../../shared/db/meta';
import type { StepsSource } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';
import { connectSamsung, connectSensor, disconnectSteps, SAMSUNG_TEXT, samsungStatus, SENSOR_TEXT, sensorStatus, syncSteps, type SamsungStatus, type SensorStatus } from '../../features/steps/steps';

/** Источник шагов: Samsung Health, шагомер телефона или вручную. */
export default function StepsScreen() {
  const { data: app } = useQuery(getAppSettings);
  const source: StepsSource = app?.stepsSource ?? 'manual';
  const [samsung, setSamsung] = useState<SamsungStatus | null>(null);
  const [sensor, setSensor] = useState<SensorStatus | null>(null);
  const [busy, setBusy] = useState<StepsSource | null>(null);
  const toast = useToast((s) => s.show);

  const refresh = async () => {
    setSamsung(await samsungStatus());
    setSensor(await sensorStatus());
  };
  useEffect(() => {
    let live = true;
    void Promise.all([samsungStatus(), sensorStatus()]).then(([a, b]) => {
      if (!live) return;
      setSamsung(a);
      setSensor(b);
    });
    return () => {
      live = false;
    };
  }, [source]);

  const run = async (which: StepsSource, fn: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(which);
    try {
      const r = await fn();
      if (r.ok) toast({ message: which === 'samsung' ? 'Samsung Health подключён' : 'Шагомер подключён', tone: 'success' });
      else Alert.alert('Не получилось подключить', r.message);
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const samsungReady = samsung === 'ready' || samsung === 'granted';
  const sensorReady = sensor === 'ready' || sensor === 'need-permission';

  return (
    <Page header={<Header title="Шаги" />}>
      <Text variant="bodyS" color="muted" style={{ paddingHorizontal: space.xxs }}>
        Выбери, откуда брать шаги. Они подтягиваются сами, когда открываешь приложение.
      </Text>

      <View style={[styles.card, source === 'samsung' && styles.active]} accessibilityLabel="Samsung Health">
        <View style={styles.row}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold', flex: 1 }}>
            Samsung Health
          </Text>
          {source === 'samsung' ? <Badge text="Подключён" /> : null}
        </View>
        <Text variant="bodyS" color={samsung && !samsungReady && samsung !== 'error' ? 'inkSoft' : 'muted'}>
          {samsung ? SAMSUNG_TEXT[samsung] : 'Проверяю…'}
        </Text>
        <Text variant="caption" color="muted">
          Samsung Health передаёт шаги через Health Connect. Gainly запросит только шаги, остальные данные не читает. В Samsung Health открой Настройки → Health Connect и разреши передачу шагов.
        </Text>
        {source === 'samsung' ? (
          <Button label="Отключить" variant="secondary" fullWidth onPress={async () => { await disconnectSteps(); void refresh(); }} />
        ) : (
          <Button label="Подключить Samsung Health" fullWidth disabled={!samsungReady} loading={busy === 'samsung'} onPress={() => run('samsung', connectSamsung)} />
        )}
      </View>

      <View style={[styles.card, source === 'sensor' && styles.active]} accessibilityLabel="Шагомер телефона">
        <View style={styles.row}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold', flex: 1 }}>
            Шагомер телефона
          </Text>
          {source === 'sensor' ? <Badge text="Подключён" /> : null}
        </View>
        <Text variant="bodyS" color="muted">
          {sensor ? SENSOR_TEXT[sensor] : 'Проверяю…'}
        </Text>
        <Text variant="caption" color="muted">
          Работает без Samsung Health. Считает только шаги самого телефона: когда он в кармане. Шаги, сделанные до первого запуска, не учитываются.
        </Text>
        {source === 'sensor' ? (
          <Button label="Отключить" variant="secondary" fullWidth onPress={async () => { await disconnectSteps(); void refresh(); }} />
        ) : (
          <Button label={sensor === 'need-permission' ? 'Разрешить и подключить' : 'Подключить шагомер'} fullWidth disabled={!sensorReady} loading={busy === 'sensor'} onPress={() => run('sensor', connectSensor)} />
        )}
      </View>

      <View style={[styles.card, source === 'manual' && styles.active]}>
        <View style={styles.row}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold', flex: 1 }}>
            Вручную
          </Text>
          {source === 'manual' ? <Badge text="Выбрано" /> : null}
        </View>
        <Text variant="bodyS" color="muted">
          Шаги вносятся кнопкой «+1000» в привычках.
        </Text>
      </View>

      {source !== 'manual' ? <Button label="Обновить шаги сейчас" variant="soft" fullWidth onPress={() => syncSteps()} /> : null}
    </Page>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <View style={styles.badge}>
      <Text variant="captionStrong" color="success">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.surface, gap: space.xs, padding: space.md },
  active: { borderColor: colors.activity },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  badge: { backgroundColor: colors.successSoft, borderRadius: radius.full, paddingVertical: 2, paddingHorizontal: space.xs },
});
