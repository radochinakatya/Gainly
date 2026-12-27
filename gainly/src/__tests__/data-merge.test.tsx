import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';
import { buildBackup } from '../features/data/backup';
import { saveProfile } from '../features/profile/repo';
import { MemoryStore } from '../shared/db/memoryStore';
import { ensureSeed } from '../shared/db/seed';
import { getStore, setStore } from '../shared/db/store';
import type { FoodEntry } from '../shared/db/types';
import { useToast } from '../shared/ui/Toast/Toast';
import DataScreen from '../app/settings/data';

const backupJson = { text: '' };

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(_dir: unknown, name?: string) {
      this.uri = typeof _dir === 'string' ? _dir : String(name ?? '');
    }
    create() {}
    write() {}
    async text() {
      return backupJson.text;
    }
  },
  Paths: { cache: 'cache' },
}));

const entry: FoodEntry = {
  id: 'from-backup',
  date: '2026-10-29',
  meal: 'lunch',
  createdAt: '2026-10-29T10:00:00Z',
  kind: 'product',
  refId: 'p',
  name: 'Кефир',
  unit: 'g',
  grams: 200,
  per100: { kcal: 40, protein: 3, fat: 1, carbs: 4, fiber: 0 },
};

beforeEach(async () => {
  jest.clearAllMocks();
  useToast.getState().hide();
  setStore(new MemoryStore());
  await ensureSeed();
  await saveProfile({
    name: 'Анна',
    sex: 'f',
    birthYear: 1999,
    heightCm: 168,
    lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' },
    goal: 'cut',
    createdAt: '2026-10-01T00:00:00Z',
  });
});

describe('объединение копии', () => {
  it('спрашивает подтверждение и добавляет только недостающее', async () => {
    await (await getStore()).put('foodEntries', entry);
    backupJson.text = JSON.stringify(await buildBackup());
    await (await getStore()).remove('foodEntries', 'from-backup');
    await (await getStore()).put('foodEntries', { ...entry, id: 'local', name: 'Творог' });

    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.json' }],
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const ok = buttons?.find((b) => b.text === 'Объединить');
      void ok?.onPress?.();
    });

    await render(<DataScreen />);
    await fireEvent.press(await screen.findByText('Объединить с копией'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Объединить с копией?', expect.stringMatching(/Недостающие записи/), expect.any(Array)));
    await waitFor(async () => expect(await (await getStore()).get('foodEntries', 'from-backup')).toMatchObject({ name: 'Кефир' }));
    expect(await (await getStore()).get('foodEntries', 'local')).toMatchObject({ name: 'Творог' });
    alert.mockRestore();
  });

  it('отмена не меняет дневник', async () => {
    await (await getStore()).put('foodEntries', { ...entry, id: 'local', name: 'Творог' });
    backupJson.text = JSON.stringify(await buildBackup());
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://backup.json' }],
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const cancel = buttons?.find((b) => b.text === 'Отмена');
      void cancel?.onPress?.();
    });

    await render(<DataScreen />);
    await fireEvent.press(await screen.findByText('Объединить с копией'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(await (await getStore()).count('foodEntries')).toBe(1);
    expect(await (await getStore()).get('foodEntries', 'from-backup')).toBeUndefined();
    alert.mockRestore();
  });
});

afterEach(() => {
  useToast.getState().hide();
});
