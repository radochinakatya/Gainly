import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { getStore } from '../../shared/db/store';
import type { DayKey, ProgressPhoto } from '../../shared/db/types';
import { uid } from '../../shared/lib/id';

export type PhotoSource = 'camera' | 'library';

const MAX_WIDTH = 1080;

const photosDir = () => new Directory(Paths.document, 'photos');

const isDataUri = (value: string) => value.startsWith('data:');

function ensureDir() {
  const dir = photosDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

async function writePhotoFile(id: string, dataUri: string): Promise<string | undefined> {
  const comma = dataUri.indexOf(',');
  if (comma < 0) return undefined;
  try {
    const dir = ensureDir();
    const file = new File(dir, `${id}.jpg`);
    const raw = dataUri.slice(comma + 1);
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    file.create({ overwrite: true });
    await file.write(bytes);
    return file.uri;
  } catch {
    return undefined;
  }
}

/** Если в базе лежит путь к файлу, для экрана и копии нужен сам снимок. */
export async function photoUri(data: string): Promise<string> {
  if (isDataUri(data) || data.startsWith('file:') || data.startsWith('content:')) return data;
  try {
    const file = new File(data);
    if (file.exists) return file.uri;
  } catch {
    /* в тестах файловой системы нет: оставляем как есть */
  }
  return data;
}

export async function photoForBackup(data: string): Promise<string> {
  if (isDataUri(data)) return data;
  try {
    const file = new File(data);
    if (!file.exists) return data;
    return `data:image/jpeg;base64,${await file.base64()}`;
  } catch {
    return data;
  }
}

async function storePhotoData(id: string, uri: string): Promise<string> {
  if (!isDataUri(uri)) return uri;
  return (await writePhotoFile(id, uri)) ?? uri;
}

async function removePhotoFile(data: string) {
  if (isDataUri(data)) return;
  try {
    const file = new File(data);
    if (file.exists) file.delete();
  } catch {
    /* файла уже нет */
  }
}

/**
 * Снимает или выбирает фото и сжимает его до 1080 px: так снимок занимает порядка 150–300 КБ.
 * Возвращает data-URI или null, если отменили или нет доступа. В базу потом пишется файл.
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

async function stored(p: ProgressPhoto): Promise<StoredPhoto> {
  if (isDataUri(p.data)) {
    const path = await storePhotoData(p.id, p.data);
    if (path !== p.data) await (await getStore()).put<ProgressPhoto>('photos', { ...p, data: path });
    return { id: p.id, date: p.date, uri: await photoUri(path) };
  }
  return { id: p.id, date: p.date, uri: await photoUri(p.data) };
}

/** Фото прогресса из базы, новые сверху. */
export async function listPhotos(limit?: number): Promise<StoredPhoto[]> {
  const rows = await (await getStore()).query<ProgressPhoto>('photos', { orderBy: 'date', desc: true, limit });
  return Promise.all(rows.map(stored));
}

/** Фото одного дня: не тянем в память всю галерею. */
export async function listPhotosOn(date: DayKey): Promise<StoredPhoto[]> {
  const rows = await (await getStore()).query<ProgressPhoto>('photos', { eq: { date } });
  return Promise.all(rows.map(stored));
}

export async function savePhotos(date: DayKey, uris: string[]) {
  if (!uris.length) return;
  const now = Date.now();
  const docs: ProgressPhoto[] = [];
  for (const [i, uri] of uris.entries()) {
    const id = uid();
    docs.push({ id, date, data: await storePhotoData(id, uri), createdAt: new Date(now + i).toISOString() });
  }
  await (await getStore()).putMany('photos', docs);
}

export async function deletePhotos(ids: string[]) {
  const store = await getStore();
  const rows = await store.getMany<ProgressPhoto>('photos', ids);
  for (const row of rows) await removePhotoFile(row.data);
  for (const id of ids) await store.remove('photos', id);
}

/** Возвращает удалённое фото на место (кнопка «Вернуть»). */
export async function restorePhoto(p: StoredPhoto) {
  await (await getStore()).put<ProgressPhoto>('photos', { id: p.id, date: p.date, data: await storePhotoData(p.id, p.uri), createdAt: new Date().toISOString() });
}

/** После восстановления копии data-URI снова кладём в файлы. */
export async function materializePhotos() {
  const store = await getStore();
  const rows = await store.query<ProgressPhoto>('photos');
  for (const p of rows) {
    if (!isDataUri(p.data)) continue;
    const path = await storePhotoData(p.id, p.data);
    if (path !== p.data) await store.put('photos', { ...p, data: path });
  }
}
