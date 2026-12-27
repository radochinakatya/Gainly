import { getStore } from './store';
import type { AppSettings, RestSettings } from './types';

type MetaDoc<T> = { id: string; value: T };

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const store = await getStore();
  const doc = await store.get<MetaDoc<T>>('meta', key);
  return doc ? doc.value : fallback;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const store = await getStore();
  await store.put<MetaDoc<T>>('meta', { id: key, value });
}

export async function deleteMeta(key: string): Promise<void> {
  const store = await getStore();
  await store.remove('meta', key);
}

export const DEFAULT_APP_SETTINGS: AppSettings = { remindEvening: true, remindBackup: true, waterGoal: 2000, stepsGoal: 8000 };
export const DEFAULT_REST: RestSettings = { compound: 150, isolation: 90, between: 120, custom: {}, auto: true, warn: true, sound: false, notify: true };

export const META = {
  profile: 'profile',
  app: 'app',
  rest: 'rest',
  activeWorkout: 'activeWorkout',
  seeded: 'seeded',
  lastSearch: 'lastSearch',
  pins: 'pins',
  lastSeenVersion: 'lastSeenVersion',
  backupCheckpoint: 'backupCheckpoint',
  lastRestSec: 'lastRestSec',
} as const;

export const getAppSettings = async (): Promise<AppSettings> => ({ ...DEFAULT_APP_SETTINGS, ...(await getMeta<Partial<AppSettings>>(META.app, {})) });
export const getRestSettings = async (): Promise<RestSettings> => ({ ...DEFAULT_REST, ...(await getMeta<Partial<RestSettings>>(META.rest, {})) });
