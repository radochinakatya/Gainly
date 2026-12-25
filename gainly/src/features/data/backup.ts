import { getMeta, META, setMeta } from '../../shared/db/meta';
import { ensureCatalog, ensureSeed } from '../../shared/db/seed';
import { getStore, TABLE_NAMES, type Doc, type TableName } from '../../shared/db/store';
import type { AppSettings, ProgressPhoto } from '../../shared/db/types';
import { materializePhotos, photoForBackup } from '../progress/photos';

export const BACKUP_VERSION = 1;

export type Backup = { app: 'gainly'; version: number; exportedAt: string; tables: Partial<Record<TableName, Doc[]>> };

export class BackupError extends Error {}

/** Данные, которые не нужно возить между телефонами. Активная тренировка и флаг справочников восстановятся сами. */
const SKIP_META = new Set<string>([META.activeWorkout, META.seeded, 'catalogSeeded']);

export async function buildBackup(now = new Date()): Promise<Backup> {
  const dump = await (await getStore()).dump();
  const tables: Backup['tables'] = {};
  for (const t of TABLE_NAMES) tables[t] = t === 'meta' ? dump.meta.filter((d) => !SKIP_META.has(d.id)) : t === 'products' ? dump.products.filter((p) => (p as { source?: string }).source !== 'catalog') : dump[t];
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
  await (await getStore()).restore(b.tables);
  await setMeta(META.seeded, 0);
  await setMeta('catalogSeeded', 0);
  await ensureSeed();
  void ensureCatalog();
  await materializePhotos();
}

/** «Удалить все данные»: БД пустая, справочники на месте, дальше приложение отправит в онбординг. */
export async function wipeAll() {
  await (await getStore()).restore({});
  await ensureSeed();
  void ensureCatalog();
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
};

export const backupFileName = (now = new Date()) => `gainly-backup-${now.toISOString().slice(0, 10)}.json`;
