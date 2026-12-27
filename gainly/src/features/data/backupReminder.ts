import { getAppSettings, getMeta, META, setMeta } from '../../shared/db/meta';
import { getStore } from '../../shared/db/store';
import type { Product } from '../../shared/db/types';

export type BackupCounts = {
  entries: number;
  workouts: number;
  products: number;
  recipes: number;
  measurements: number;
};

export type BackupCheckpoint = BackupCounts & { at?: string };

export const BACKUP_STEPS: BackupCounts = {
  entries: 25,
  workouts: 3,
  products: 5,
  recipes: 3,
  measurements: 4,
};

export async function currentBackupCounts(): Promise<BackupCounts> {
  const store = await getStore();
  const products = await store.query<Product>('products');
  return {
    entries: await store.count('foodEntries'),
    workouts: await store.count('workouts'),
    products: products.filter((p) => p.source !== 'catalog' && p.source !== 'base').length,
    recipes: await store.count('recipes'),
    measurements: await store.count('measurements'),
  };
}

export function crossedBackupSteps(current: BackupCounts, checkpoint: BackupCounts, steps: BackupCounts = BACKUP_STEPS): boolean {
  return (Object.keys(steps) as (keyof BackupCounts)[]).some((k) => current[k] - checkpoint[k] >= steps[k]);
}

export async function loadBackupCheckpoint(): Promise<BackupCheckpoint> {
  return getMeta<BackupCheckpoint>(META.backupCheckpoint, { entries: 0, workouts: 0, products: 0, recipes: 0, measurements: 0 });
}

export async function markBackupCheckpoint(now = new Date()): Promise<void> {
  const counts = await currentBackupCounts();
  await setMeta(META.backupCheckpoint, { ...counts, at: now.toISOString() });
}

/** Просьба сохранить копию: данные заметно выросли с прошлого сохранения, обновление в этот запуск её не перекрывает. */
export async function shouldRemindBackup(opts: { updateLaunch: boolean }): Promise<boolean> {
  const app = await getAppSettings();
  if (!app.remindBackup || opts.updateLaunch) return false;
  const [current, checkpoint] = await Promise.all([currentBackupCounts(), loadBackupCheckpoint()]);
  if (!checkpoint.at && current.entries + current.workouts + current.measurements === 0) return false;
  return crossedBackupSteps(current, checkpoint);
}
