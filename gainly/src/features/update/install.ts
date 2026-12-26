import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { saveAutoBackup } from '../data/backup';
import { parseSha256, UpdateError, type AppRelease } from './github';

const APK_MIME = 'application/vnd.android.package-archive';
const FLAG_GRANT_READ_URI_PERMISSION = 1;

export function currentAppVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';
}

export function currentBuildCode(): string | undefined {
  return Application.nativeBuildVersion ?? (Constants.expoConfig?.android?.versionCode != null ? String(Constants.expoConfig.android.versionCode) : undefined);
}

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha256Of(file: File): Promise<string> {
  return toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new Uint8Array(await file.arrayBuffer())));
}

async function expectedSha256(release: AppRelease): Promise<string | undefined> {
  if (!release.sha256) return undefined;
  const res = await fetch(release.sha256.url, { headers: { 'User-Agent': 'Gainly-Android' } });
  if (!res.ok) return undefined;
  return parseSha256(await res.text());
}

/** Скачивает APK релиза в кэш, сверяет SHA-256 если он опубликован, и открывает системный установщик. */
export async function downloadAndInstall(release: AppRelease, onProgress?: (ratio: number) => void): Promise<void> {
  if (Platform.OS !== 'android') throw new UpdateError('apk', 'Установка обновления доступна на Android');
  await saveAutoBackup();
  const dest = new File(Paths.cache, release.apk.name);
  const file = await File.downloadFileAsync(release.apk.url, dest, {
    idempotent: true,
    headers: { Accept: 'application/octet-stream', 'User-Agent': 'Gainly-Android' },
    onProgress: ({ bytesWritten, totalBytes }) => {
      if (totalBytes > 0) onProgress?.(bytesWritten / totalBytes);
    },
  });
  const expected = await expectedSha256(release);
  if (expected) {
    const actual = await sha256Of(file);
    if (actual !== expected) {
      file.delete();
      throw new UpdateError('apk', 'Файл обновления не совпал с контрольной суммой. Скачай релиз ещё раз');
    }
  }
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    type: APK_MIME,
  });
}

export async function openInstallPermission() {
  if (Platform.OS !== 'android') return;
  await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES, { data: 'package:com.gainly.app' });
}
