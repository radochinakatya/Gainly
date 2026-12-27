import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { DeviceMobileIcon } from 'phosphor-react-native';
import { backupFileName, BackupError, buildBackup, dataStats, markBackupDone, mergeBackup, parseBackup, restoreBackup, wipeAll } from '../../features/data/backup';
import { useOnboarding } from '../../features/profile/onboarding';
import { useSession } from '../../features/workouts/session';
import { getAppSettings, META, setMeta } from '../../shared/db/meta';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate, dayKey } from '../../shared/lib/dates';
import { formatNumber, plural } from '../../shared/lib/format';
import { syncReminders } from '../../shared/lib/notifications';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { IconTile } from '../../shared/ui/Blocks/blocks';
import { Switch } from '../../shared/ui/controls/controls';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const size = (bytes: number) => (bytes >= 1_000_000 ? `${formatNumber(bytes / 1_000_000, 1)} МБ` : `${Math.max(1, Math.round(bytes / 1000))} КБ`);

/** 5.5 Мои данные: копия, восстановление, удаление. */
export default function DataScreen() {
  const { data } = useQuery(async () => ({ s: await dataStats(), app: await getAppSettings() }));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<'save' | 'restore' | 'merge' | 'wipe' | null>(null);
  const toast = useToast((s) => s.show);

  const save = async () => {
    setBusy('save');
    try {
      const text = JSON.stringify(await buildBackup());
      const file = new File(Paths.cache, backupFileName());
      file.create({ overwrite: true });
      file.write(text);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Резервная копия Gainly', UTI: 'public.json' });
      else toast({ message: 'На этом устройстве нельзя поделиться файлом' });
      await markBackupDone();
      toast({ message: 'Копия готова', sub: 'Сохрани файл в облако или отправь себе', tone: 'success' });
    } catch {
      toast({ message: 'Не получилось сделать копию. Попробуй ещё раз' });
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const backup = parseBackup(await new File(res.assets[0].uri).text());
      Alert.alert('Заменить данные из копии?', `Текущие данные будут заменены данными из файла${backup.exportedAt ? ` от ${formatDate(backup.exportedAt.slice(0, 10))}` : ''}.`, [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Восстановить',
          style: 'destructive',
          onPress: async () => {
            await restoreBackup(backup);
            await useSession.getState().load();
            useOnboarding.getState().reset();
            toast({ message: 'Данные восстановлены', tone: 'success' });
          },
        },
      ]);
    } catch (e) {
      toast({ message: e instanceof BackupError ? e.message : 'Не получилось прочитать файл' });
    } finally {
      setBusy(null);
    }
  };

  const merge = async () => {
    setBusy('merge');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const backup = parseBackup(await new File(res.assets[0].uri).text());
      Alert.alert('Объединить с копией?', `Недостающие записи будут добавлены из файла${backup.exportedAt ? ` от ${formatDate(backup.exportedAt.slice(0, 10))}` : ''}. Уже сохранённые данные останутся как есть.`, [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Объединить',
          onPress: async () => {
            await mergeBackup(backup);
            toast({ message: 'Копия объединена', sub: 'Добавлено то, чего ещё не было', tone: 'success' });
          },
        },
      ]);
    } catch (e) {
      toast({ message: e instanceof BackupError ? e.message : 'Не получилось прочитать файл' });
    } finally {
      setBusy(null);
    }
  };

  const wipe = async () => {
    setBusy('wipe');
    try {
      await wipeAll();
      useSession.setState({ session: null, persistError: null });
      useOnboarding.getState().reset();
      await syncReminders({ remindEvening: false, remindBackup: false });
      router.replace('/onboarding/about');
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (v: boolean) => {
    const cur = await getAppSettings();
    await setMeta(META.app, { ...cur, remindBackup: v });
    await syncReminders({ remindEvening: cur.remindEvening, remindBackup: v });
  };

  const s = data?.s;
  const remind = data?.app.remindBackup ?? true;
  return (
    <Page header={<Header title="Мои данные" />}>
      <View style={styles.where}>
        <IconTile icon={DeviceMobileIcon} bg={colors.surface} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Всё хранится на этом телефоне
          </Text>
          <Text variant="bodyS" color="waterInk">
            {s ? `${size(s.bytes)}: ${s.entries} ${plural(s.entries, ['запись питания', 'записи питания', 'записей питания'])}, ${s.workouts} ${plural(s.workouts, ['тренировка', 'тренировки', 'тренировок'])}, ${s.measurements} ${plural(s.measurements, ['замер', 'замера', 'замеров'])}` : '…'}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Резервная копия
          </Text>
          <Text variant="caption" color="muted">
            {data?.app.lastBackupAt ? `последняя ${formatDate(dayKey(new Date(data.app.lastBackupAt)))}` : 'ещё не делала'}
          </Text>
        </View>
        <Text variant="bodyS" color="inkSoft">
          Файл в формате JSON. Сохрани его в облако или отправь себе, чтобы перенести данные на новый телефон.
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <Button label="Скачать копию" loading={busy === 'save'} onPress={save} style={{ flex: 1 }} />
          <Button label="Восстановить" variant="soft" loading={busy === 'restore'} onPress={restore} style={{ flex: 1 }} />
        </View>
        <Button label="Объединить с копией" variant="ghost" loading={busy === 'merge'} onPress={merge} />
        <View style={[styles.row, styles.line]}>
          <View style={{ flex: 1 }}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              Напоминать о копии
            </Text>
            <Text variant="caption" color="muted">
              {remind ? 'каждое воскресенье в 20:00' : 'выключено'}
            </Text>
          </View>
          <Switch value={remind} onChange={toggle} label="Напоминать о копии" />
        </View>
      </View>

      <View style={styles.card}>
        {!asking ? (
          <Button label="Удалить все данные" variant="outlineDanger" fullWidth onPress={() => setAsking(true)} />
        ) : (
          <>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              Удалить всё без возврата?
            </Text>
            <Text variant="bodyS" color="inkSoft">
              Питание, тренировки, план и замеры исчезнут. Сначала лучше скачать копию.
            </Text>
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              <Button label="Отмена" variant="soft" onPress={() => setAsking(false)} style={{ flex: 1 }} />
              <Button label="Удалить" loading={busy === 'wipe'} onPress={wipe} style={{ backgroundColor: colors.danger, flex: 1 }} />
            </View>
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  where: { backgroundColor: colors.waterSoft, borderRadius: radius.xl, flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  line: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
});
