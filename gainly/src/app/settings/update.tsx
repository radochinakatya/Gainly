import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchLatestRelease, GITHUB_RELEASES_URL, isNewerVersion, UpdateError, type AppRelease } from '../../features/update/github';
import { currentAppVersion, currentBuildCode, downloadAndInstall, openInstallPermission } from '../../features/update/install';
import { formatNumber } from '../../shared/lib/format';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Header, Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

const size = (bytes: number) => (bytes >= 1_000_000 ? `${formatNumber(bytes / 1_000_000, 1)} МБ` : `${Math.max(1, Math.round(bytes / 1000))} КБ`);

/** Обновление приложения из релиза на GitHub. */
export default function UpdateScreen() {
  const installed = currentAppVersion();
  const build = currentBuildCode();
  const [busy, setBusy] = useState<'check' | 'install' | null>(null);
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [status, setStatus] = useState<string>('Проверь GitHub: если там есть более новая версия, её можно скачать и поставить поверх текущей.');
  const [progress, setProgress] = useState<number | null>(null);
  const toast = useToast((s) => s.show);

  const check = useCallback(async () => {
    setBusy('check');
    setProgress(null);
    try {
      const latest = await fetchLatestRelease();
      setRelease(latest);
      setStatus(isNewerVersion(latest.version, installed) ? `Доступна версия ${latest.version}` : `У тебя уже последняя версия ${installed}`);
    } catch (e) {
      setRelease(null);
      setStatus(e instanceof UpdateError ? e.message : 'Не получилось проверить обновление');
    } finally {
      setBusy(null);
    }
  }, [installed]);

  const install = async () => {
    if (!release) return;
    setBusy('install');
    setProgress(0);
    try {
      await downloadAndInstall(release, setProgress);
      toast({ message: 'Открой установщик Android', sub: 'Подтверди обновление, данные на телефоне сохранятся', tone: 'success' });
    } catch (e) {
      toast({ message: e instanceof UpdateError ? e.message : 'Не получилось скачать обновление' });
    } finally {
      setBusy(null);
    }
  };

  const newer = !!release && isNewerVersion(release.version, installed);

  return (
    <Page header={<Header title="Обновление" />}>
      <View style={styles.card}>
        <Text variant="caption" color="muted">
          Сейчас установлено
        </Text>
        <Text variant="h2">
          {installed}
          {build ? ` (${build})` : ''}
        </Text>
        <Text variant="bodyS" color="inkSoft">
          {status}
        </Text>
        <Button label="Проверить GitHub" loading={busy === 'check'} onPress={check} />
      </View>

      {release ? (
        <View style={styles.card}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {release.title}
          </Text>
          <Text variant="caption" color="muted">
            {release.apk.name}, {size(release.apk.size)}
          </Text>
          {release.notes ? (
            <Text variant="bodyS" color="inkSoft">
              {release.notes}
            </Text>
          ) : null}
          {progress != null ? (
            <Text variant="caption" color="muted">
              Скачано {Math.round(progress * 100)}%
            </Text>
          ) : null}
          {newer ? <Button label="Скачать и установить" loading={busy === 'install'} onPress={install} /> : null}
          <Button label="Открыть страницу релиза" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(release.page)} />
        </View>
      ) : (
        <Button label="Все релизы на GitHub" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(GITHUB_RELEASES_URL)} />
      )}

      <View style={styles.card}>
        <Text variant="bodyS" color="inkSoft">
          Обновление ставится поверх текущей версии, если APK подписан тем же ключом. Телефон может попросить разрешить установку из Gainly.
        </Text>
        <Button label="Разрешить установку из приложения" variant="secondary" onPress={() => openInstallPermission()} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
});
