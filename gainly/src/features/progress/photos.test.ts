import { MemoryStore } from '../../shared/db/memoryStore';
import { setStore } from '../../shared/db/store';
import { deletePhotos, listPhotos, restorePhoto, savePhotos } from './photos';

beforeEach(() => setStore(new MemoryStore()));

describe('фото прогресса', () => {
  it('удаляется из базы и возвращается кнопкой «Вернуть»', async () => {
    await savePhotos('2026-11-10', ['data:image/jpeg;base64,AAA']);
    await savePhotos('2026-11-16', ['data:image/jpeg;base64,BBB']);
    const [newest, older] = await listPhotos();
    expect([newest.date, older.date]).toEqual(['2026-11-16', '2026-11-10']);
    await deletePhotos([newest.id]);
    expect((await listPhotos()).map((p) => p.date)).toEqual(['2026-11-10']);
    await restorePhoto(newest);
    const back = await listPhotos();
    expect(back.map((p) => p.date)).toEqual(['2026-11-16', '2026-11-10']);
    expect(back[0].uri.length).toBeGreaterThan(0);
    expect(back[0].date).toBe('2026-11-16');
  });
});
