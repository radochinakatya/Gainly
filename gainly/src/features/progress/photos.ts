import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { getStore } from '../../shared/db/store';
import type { DayKey, ProgressPhoto } from '../../shared/db/types';
import { uid } from '../../shared/lib/id';

export type PhotoSource = 'camera' | 'library';

const MAX_WIDTH = 1080;

/**
 * Снимает или выбирает фото и сжимает его до 1080 px: так снимок занимает порядка 150–300 КБ
 * и спокойно лежит в базе данных. Возвращает data-URI или null, если отменили или нет доступа.
 */
export async function pickPhoto(source: PhotoSource): Promise<string | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return null;
  const image = await ImageManipulator.manipulate(res.assets[0].uri).resize({ width: MAX_WIDTH }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
}

export type StoredPhoto = { id: string; date: DayKey; uri: string };

/** Фото прогресса из базы, новые сверху. */
export async function listPhotos(limit?: number): Promise<StoredPhoto[]> {
  const rows = await (await getStore()).query<ProgressPhoto>('photos', { orderBy: 'date', desc: true, limit });
  return rows.map((p) => ({ id: p.id, date: p.date, uri: p.data }));
}

/** Фото одного дня: не тянем в память всю галерею. */
export async function listPhotosOn(date: DayKey): Promise<StoredPhoto[]> {
  const rows = await (await getStore()).query<ProgressPhoto>('photos', { eq: { date } });
  return rows.map((p) => ({ id: p.id, date: p.date, uri: p.data }));
}

export async function savePhotos(date: DayKey, uris: string[]) {
  if (!uris.length) return;
  const now = Date.now();
  await (await getStore()).putMany(
    'photos',
    uris.map((data, i): ProgressPhoto => ({ id: `${uid()}`, date, data, createdAt: new Date(now + i).toISOString() })),
  );
}

export async function deletePhotos(ids: string[]) {
  const store = await getStore();
  for (const id of ids) await store.remove('photos', id);
}

/** Возвращает удалённое фото на место (кнопка «Вернуть»). */
export async function restorePhoto(p: StoredPhoto) {
  await (await getStore()).put<ProgressPhoto>('photos', { id: p.id, date: p.date, data: p.uri, createdAt: new Date().toISOString() });
}
