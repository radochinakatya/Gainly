import { MemoryStore } from '../../shared/db/memoryStore';
import { getMeta, META, setMeta } from '../../shared/db/meta';
import { getStore, setStore } from '../../shared/db/store';
import type { FoodEntry, Product } from '../../shared/db/types';
import { ensureSeed } from '../../shared/db/seed';
import { saveProfile, getProfile } from '../profile/repo';
import { backupFileName, BackupError, buildBackup, dataStats, mergeBackup, parseBackup, restoreAutoBackupIfNeeded, restoreBackup, saveAutoBackup, wipeAll } from './backup';

const entry: FoodEntry = { id: 'e1', date: '2026-10-29', meal: 'lunch', createdAt: '2026-10-29T10:00:00Z', kind: 'product', refId: 'p', name: 'Творог', unit: 'g', grams: 200, per100: { kcal: 121, protein: 17, fat: 5, carbs: 3, fiber: 0 } };

beforeEach(async () => {
  setStore(new MemoryStore());
  await ensureSeed();
  await saveProfile({ name: 'Анна', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: '2026-10-01T00:00:00Z' });
  await (await getStore()).put('foodEntries', entry);
  await setMeta(META.activeWorkout, { title: 'временное' });
});

describe('резервная копия', () => {
  it('копия содержит данные, но не активную тренировку и не служебный флаг', async () => {
    const b = await buildBackup(new Date('2026-10-29T12:00:00Z'));
    expect(b).toMatchObject({ app: 'gainly', version: 1, exportedAt: '2026-10-29T12:00:00.000Z' });
    expect(b.tables.foodEntries).toEqual([entry]);
    const metaIds = b.tables.meta!.map((d) => d.id);
    expect(metaIds).toContain('profile');
    expect(metaIds).not.toContain('activeWorkout');
    expect(backupFileName(new Date('2026-10-29T12:00:00Z'))).toBe('gainly-backup-2026-10-29.json');
  });

  it('круг «скачать → стереть → восстановить» возвращает все данные', async () => {
    const text = JSON.stringify(await buildBackup());
    await wipeAll();
    expect(await getProfile()).toBeNull();
    expect(await (await getStore()).count('foodEntries')).toBe(0);
    await restoreBackup(parseBackup(text));
    expect((await getProfile())?.name).toBe('Анна');
    expect(await (await getStore()).get('foodEntries', 'e1')).toEqual(entry);
  });

  it('после удаления справочники остаются (поиск продуктов не пустой)', async () => {
    await wipeAll();
    expect(await (await getStore()).count('products')).toBeGreaterThan(50);
    expect(await (await getStore()).count('exercises')).toBeGreaterThan(20);
  });

  it('восстановление заменяет, а не смешивает', async () => {
    const text = JSON.stringify(await buildBackup());
    await (await getStore()).put('foodEntries', { ...entry, id: 'extra' });
    await restoreBackup(parseBackup(text));
    expect(await (await getStore()).count('foodEntries')).toBe(1);
  });

  it('объединение добавляет недостающее и не затирает текущие записи', async () => {
    const incoming = parseBackup(JSON.stringify(await buildBackup()));
    await (await getStore()).put('foodEntries', { ...entry, id: 'local', name: 'Кефир' });
    await mergeBackup(incoming);
    expect(await (await getStore()).get('foodEntries', 'e1')).toEqual(entry);
    expect(await (await getStore()).get('foodEntries', 'local')).toMatchObject({ name: 'Кефир' });
  });

  it('пустая копия не стирает дневник', async () => {
    await expect(restoreBackup(parseBackup('{"app":"gainly","version":1,"tables":{}}'))).rejects.toThrow(/нет дневника/);
    expect(await (await getStore()).count('foodEntries')).toBe(1);
    expect((await getProfile())?.name).toBe('Анна');
  });

  it('свои продукты переживают копию', async () => {
    const p: Product = { id: 'mine', name: 'Хлебцы', unit: 'g', source: 'custom', per100: { kcal: 310, protein: 11, fat: 2, carbs: 62, fiber: 14 } };
    await (await getStore()).put('products', p);
    const text = JSON.stringify(await buildBackup());
    await wipeAll();
    await restoreBackup(parseBackup(text));
    expect(await (await getStore()).get('products', 'mine')).toEqual(p);
  });

  it('статистика: записи и размер', async () => {
    const s = await dataStats();
    expect(s).toMatchObject({ entries: 1, workouts: 0, measurements: 0 });
    expect(s.bytes).toBeGreaterThan(1000);
  });
});

describe('проверка файла перед восстановлением', () => {
  it.each([
    ['не JSON', 'привет', /не файл резервной копии/],
    ['чужой файл', '{"hello":1}', /не резервная копия Gainly/],
    ['новая версия', '{"app":"gainly","version":99,"tables":{}}', /более новой версии/],
    ['битая таблица', '{"app":"gainly","version":1,"tables":{"foodEntries":[{"name":"без id"}]}}', /повреждена таблица/],
  ])('%s → понятная ошибка', (_n, text, re) => {
    expect(() => parseBackup(text)).toThrow(BackupError);
    expect(() => parseBackup(text)).toThrow(re);
  });

  it('неудачный разбор не трогает данные', async () => {
    expect(() => parseBackup('{}')).toThrow();
    expect(await (await getStore()).count('foodEntries')).toBe(1);
    expect(await getMeta(META.profile, null)).not.toBeNull();
  });
});

describe('локальная копия на случай обновления', () => {
  it('возвращает профиль и дневник, если после обновления база пустая', async () => {
    await saveAutoBackup();
    await (await getStore()).restore({});
    await ensureSeed();
    expect(await getProfile()).toBeNull();
    expect(await restoreAutoBackupIfNeeded()).toBe(true);
    expect((await getProfile())?.name).toBe('Анна');
    expect(await (await getStore()).get('foodEntries', 'e1')).toEqual(entry);
  });

  it('после «удалить всё» автокопия не возвращает старые данные', async () => {
    await saveAutoBackup();
    await wipeAll();
    expect(await restoreAutoBackupIfNeeded()).toBe(false);
    expect(await getProfile()).toBeNull();
  });
});
