import { File, Paths } from 'expo-file-system';
import { getMeta, META, setMeta } from '../../shared/db/meta';
import { ensureCatalog, ensureSeed } from '../../shared/db/seed';
import { getStore, TABLE_NAMES, type Doc, type TableName } from '../../shared/db/store';
import type { AppSettings, Product, Profile, ProgressPhoto } from '../../shared/db/types';
import { materializePhotos, photoForBackup } from '../progress/photos';
import { getProfile } from '../profile/repo';
import { markBackupCheckpoint } from './backupReminder';

export const BACKUP_VERSION = 1;

export type Backup = { app: 'gainly'; version: number; exportedAt: string; tables: Partial<Record<TableName, Doc[]>> };

export class BackupError extends Error {}

/** Данные, которые не нужно возить между телефонами. Активная тренировка и флаг справочников восстановятся сами. */
const SKIP_META = new Set<string>([META.activeWorkout, META.seeded, 'catalogSeeded']);

async function backupProducts(): Promise<Product[]> {
  const store = await getStore();
  const ids = (await store.listIndex('products')).filter((r) => r.source !== 'catalog').map((r) => r.id);
  return store.getMany<Product>('products', ids);
}

export async function buildBackup(now = new Date()): Promise<Backup> {
  const store = await getStore();
  const tables: Backup['tables'] = {};
  for (const t of TABLE_NAMES) {
    if (t === 'products') tables.products = await backupProducts();
    else if (t === 'meta') tables.meta = (await store.query('meta')).filter((d) => !SKIP_META.has(d.id));
    else tables[t] = await store.query(t);
  }
  if (tables.photos) {
    tables.photos = await Promise.all(
      (tables.photos as ProgressPhoto[]).map(async (p) => ({ ...p, data: await photoForBackup(p.data) })),
    );
  }
  return { app: 'gainly', version: BACKUP_VERSION, exportedAt: now.toISOString(), tables };
}

/** Проверяет файл копии, прежде чем что-то стирать: неверный файл не должен уничтожить данные. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Это не файл резервной копии: не получилось прочитать JSON');
  }
  const b = raw as Partial<Backup> | null;
  if (!b || b.app !== 'gainly' || typeof b.tables !== 'object' || b.tables === null) throw new BackupError('Это не резервная копия Gainly');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new BackupError('Копия сделана в более новой версии приложения. Обнови Gainly и повтори');
  const tables: Backup['tables'] = {};
  for (const t of TABLE_NAMES) {
    const rows = (b.tables as Record<string, unknown>)[t];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof (r as Doc).id !== 'string')) throw new BackupError(`В копии повреждена таблица «${t}»`);
    tables[t] = rows as Doc[];
  }
  return { app: 'gainly', version: b.version, exportedAt: String(b.exportedAt ?? ''), tables };
}

export async function restoreBackup(b: Backup) {
  if (!backupHasUserData(b) && (await currentHasUserData())) {
    throw new BackupError('В копии нет дневника, тренировок и профиля. Текущие данные оставлены как были');
  }
  await (await getStore()).restore(b.tables);
  await setMeta(META.seeded, 0);
  await setMeta('catalogSeeded', 0);
  await ensureSeed();
  void ensureCatalog();
  await materializePhotos();
  await saveAutoBackup();
}

/** Добавляет из копии то, чего ещё нет, и не затирает уже сохранённое. */
export async function mergeBackup(b: Backup) {
  const store = await getStore();
  for (const t of TABLE_NAMES) {
    const incoming = b.tables[t];
    if (!incoming?.length) continue;
    if (t === 'meta') {
      for (const row of incoming) {
        if (SKIP_META.has(row.id)) continue;
        if (await store.get('meta', row.id)) continue;
        await store.put('meta', row);
      }
      continue;
    }
    const missing: Doc[] = [];
    for (const row of incoming) {
      if (!(await store.get(t, row.id))) missing.push(row);
    }
    if (missing.length) await store.putMany(t, missing);
  }
  await ensureSeed();
  void ensureCatalog();
  await materializePhotos();
  await saveAutoBackup();
}

/** «Удалить все данные»: БД пустая, справочники на месте, дальше приложение отправит в онбординг. */
export async function wipeAll() {
  await (await getStore()).restore({});
  await ensureSeed();
  void ensureCatalog();
  clearAutoBackup();
}

const AUTO_BACKUP = 'gainly-autobackup.json';
const autoBackupFile = () => new File(Paths.document, AUTO_BACKUP);

const backupHasUserData = (b: Backup) => {
  const meta = b.tables.meta ?? [];
  const profile = meta.find((d) => d.id === META.profile) as { value?: Profile } | undefined;
  return (
    !!profile?.value?.name ||
    (b.tables.foodEntries?.length ?? 0) > 0 ||
    (b.tables.workouts?.length ?? 0) > 0 ||
    (b.tables.measurements?.length ?? 0) > 0 ||
    (b.tables.recipes?.length ?? 0) > 0 ||
    (b.tables.dishes?.length ?? 0) > 0
  );
};

async function currentHasUserData() {
  return backupHasUserData(await buildBackup());
}

/** Пишет локальную копию в документы приложения: обновление APK её не стирает. */
export async function saveAutoBackup() {
  try {
    const file = autoBackupFile();
    file.create({ overwrite: true });
    file.write(JSON.stringify(await buildBackup()));
  } catch {
    /* в тестах или без файловой системы копия просто не пишется */
  }
}

export function clearAutoBackup() {
  try {
    const file = autoBackupFile();
    if (file.exists) file.delete();
  } catch {
    /* файла уже нет */
  }
}

/**
 * Если после обновления профиль пропал, а локальная копия на месте — возвращаем данные.
 * Намеренное «удалить всё» сначала стирает эту копию, поэтому пустой старт не откатывается.
 */
export async function restoreAutoBackupIfNeeded() {
  try {
    if (await getProfile()) return false;
    const file = autoBackupFile();
    if (!file.exists) return false;
    const backup = parseBackup(await file.text());
    if (!backupHasUserData(backup)) return false;
    await restoreBackup(backup);
    return true;
  } catch {
    return false;
  }
}

export type DataStats = { bytes: number; entries: number; workouts: number; measurements: number };

export async function dataStats(): Promise<DataStats> {
  const store = await getStore();
  const [entries, workouts, measurements, photos] = await Promise.all([
    store.count('foodEntries'),
    store.count('workouts'),
    store.count('measurements'),
    store.query<ProgressPhoto>('photos'),
  ]);
  const photoBytes = photos.reduce((n, p) => n + p.data.length, 0);
  const bytes = entries * 400 + workouts * 800 + measurements * 120 + photoBytes + 2000;
  return { bytes, entries, workouts, measurements };
}

export const markBackupDone = async (now = new Date()) => {
  const cur = await getMeta<Partial<AppSettings>>(META.app, {});
  await setMeta(META.app, { ...cur, lastBackupAt: now.toISOString() });
  await markBackupCheckpoint(now);
};

export const backupFileName = (now = new Date()) => `gainly-backup-${now.toISOString().slice(0, 10)}.json`;
