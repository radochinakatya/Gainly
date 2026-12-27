import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoRouter from 'expo-router';
import * as FatSecret from '../features/nutrition/api/fatsecret';
import { loadDiary } from '../features/nutrition/diary';
import { addEntry, entriesForDay, productItem, saveProduct } from '../features/nutrition/repo';
import { saveProfile , refreshNorm } from '../features/profile/repo';
import { saveMeasurement } from '../features/progress/repo';
import { MemoryStore } from '../shared/db/memoryStore';
import { ensureSeed } from '../shared/db/seed';
import { BASE_PRODUCTS } from '../shared/db/seed/products';
import { getStore, setStore } from '../shared/db/store';
import type { FoodEntry, Product } from '../shared/db/types';
import { addDays, today } from '../shared/lib/dates';
import { useToast } from '../shared/ui/Toast/Toast';
import Food from '../app/(tabs)/food';
import Today from '../app/(tabs)/index';
import Habits from '../app/habits';
import Scan from '../app/food/scan';
import EntryEdit from '../app/food/entry/[id]';
import ProductScreen from '../app/food/product/[id]';
import FoodSearch from '../app/food/search';
import { getValue } from '../features/habits/repo';
import { WATER_ID } from '../features/habits/lib/habits';

const { router, __state } = ExpoRouter as unknown as { router: Record<string, jest.Mock>; __state: { params: Record<string, string> } };
const find = (name: string) => BASE_PRODUCTS.find((p) => p.name === name)!;
const profile = { name: 'Анна', sex: 'f' as const, birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8' as const, workouts: '3-4' as const, workoutLen: '60-90' as const, daily: 'mixed' as const }, goal: 'cut' as const, createdAt: new Date().toISOString() };

async function seedUser() {
  await saveProfile(refreshNorm(profile, 61.4));
  await saveMeasurement(today(), { weightKg: 61.4 });
}
const runToast = async () => {
  const action = useToast.getState().action;
  expect(action).toBeDefined();
  await act(async () => action!.run());
};

beforeEach(async () => {
  jest.clearAllMocks();
  __state.params = {};
  setStore(new MemoryStore());
  await ensureSeed();
  useToast.getState().hide();
});

describe('дневник питания: удаление смахиванием', () => {
  it('запись удаляется смахиванием влево, «Вернуть» возвращает её', async () => {
    await seedUser();
    await addEntry(productItem(find('Банан')), 120, today(), 'breakfast');
    await addEntry(productItem(find('Творог 5%')), 100, today(), 'breakfast');
    await render(<Food />);
    await fireEvent(await screen.findByLabelText('Изменить: Банан, 120 г'), 'swipeableOpen');
    await waitFor(async () => expect((await entriesForDay(today())).map((e) => e.name)).toEqual(['Творог 5%']));
    expect(useToast.getState().message).toBe('Удалено из завтрака: Банан');
    await runToast();
    expect((await entriesForDay(today())).map((e) => e.name).sort()).toEqual(['Банан', 'Творог 5%']);
  });

  it('долгое нажатие на шапку и «Удалить приём целиком» убирают весь приём, остальные не трогает, и всё возвращается', async () => {
    await seedUser();
    await addEntry(productItem(find('Банан')), 120, today(), 'breakfast');
    await addEntry(productItem(find('Яблоко')), 150, today(), 'breakfast');
    await addEntry(productItem(find('Гречка отварная')), 150, today(), 'lunch');
    await render(<Food />);
    await screen.findByText('Банан');
    await fireEvent(screen.getByText('Завтрак'), 'longPress');
    await fireEvent.press(await screen.findByText('Удалить приём целиком'));
    await waitFor(async () => expect((await entriesForDay(today())).map((e) => e.meal)).toEqual(['lunch']));
    expect(useToast.getState().message).toBe('Завтрак удалён');
    expect(useToast.getState().sub).toBe('2 записи');
    await runToast();
    expect(await entriesForDay(today())).toHaveLength(3);
  });

  it('у пустого приёма пищи нет ни прочерка, ни подсказки «Отметь голод и сытость»', async () => {
    await seedUser();
    await render(<Food />);
    await screen.findByText('Завтрак');
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.queryByText(/Отметь голод/)).toBeNull();
    expect(screen.getAllByText('Пока пусто')).toHaveLength(4);
  });
});

describe('дневник питания: вечером еда не «дублируется» в ужин', () => {
  const evening = new Date(2026, 10, 15, 20, 30);

  it('завтрак, добавленный сегодня, не попадает в подсказки ужина', async () => {
    await seedUser();
    const banana = productItem(find('Банан'));
    for (let i = 1; i <= 3; i++) await addEntry(banana, 120, addDays(today(), -i), 'dinner'); // раньше ужинала бананом
    await addEntry(banana, 120, today(), 'breakfast'); // а сегодня добавила в завтрак
    const d = await loadDiary(today(), evening);
    expect(d.suggestMeal).toBe('dinner');
    expect(d.meals.find((m) => m.meal === 'dinner')!.entries).toEqual([]);
    expect(d.suggestions.map((s) => s.name)).not.toContain('Банан');
  });

  it('если на ужин раньше другое, подсказывается оно, а не то, что ела за завтраком', async () => {
    await seedUser();
    const curd = productItem(find('Творог 5%'));
    for (let i = 1; i <= 3; i++) await addEntry(curd, 200, addDays(today(), -i), 'dinner');
    await addEntry(productItem(find('Овсянка на молоке 2,5%')), 250, today(), 'breakfast');
    const d = await loadDiary(today(), evening);
    expect(d.suggestions.map((s) => s.name)).toEqual(['Творог 5%']);
  });

  it('без истории ужинов подсказок нет, и пустой ужин остаётся пустым', async () => {
    await seedUser();
    await addEntry(productItem(find('Банан')), 120, today(), 'breakfast');
    const d = await loadDiary(today(), evening);
    expect(d.suggestions).toEqual([]);
  });

  it('добавление в завтрак вечером создаёт одну запись именно в завтраке', async () => {
    await seedUser();
    __state.params = { id: find('Банан').id, meal: 'breakfast', grams: '120' };
    await render(<ProductScreen />);
    await fireEvent.press(await screen.findByText(/Добавить в завтрак/));
    await screen.findByText('Добавлено');
    const rows = await entriesForDay(today());
    expect(rows).toHaveLength(1);
    expect(rows[0].meal).toBe('breakfast');
  });
});

describe('вода: можно убрать лишнее', () => {
  it('в дневнике «−» убирает 250 мл и не уходит ниже нуля', async () => {
    await seedUser();
    await render(<Food />);
    await screen.findByText('Вода');
    await fireEvent.press(screen.getByLabelText('Добавить 250 мл воды'));
    await fireEvent.press(screen.getByLabelText('Добавить 250 мл воды'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(500));
    await fireEvent.press(screen.getByLabelText('Убрать 250 мл воды'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(250));
    await fireEvent.press(screen.getByLabelText('Убрать 250 мл воды'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(0));
    expect(screen.getByLabelText('Убрать 250 мл воды').props.accessibilityState?.disabled ?? true).toBeTruthy();
  });

  it('на главном экране есть «−» у воды', async () => {
    await seedUser();
    await render(<Today />);
    await screen.findByText('Вода');
    await fireEvent.press(screen.getByLabelText('Добавить стакан 250 мл'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(250));
    await fireEvent.press(screen.getByLabelText('Убрать стакан 250 мл'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(0));
  });

  it('в привычках тоже', async () => {
    await seedUser();
    await render(<Habits />);
    await fireEvent.press(await screen.findByLabelText('Добавить 250 мл'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(250));
    await fireEvent.press(screen.getByLabelText('Убрать 250 мл'));
    await waitFor(async () => expect(await getValue(WATER_ID, today())).toBe(0));
  });
});

describe('ручная правка КБЖУ продукта', () => {
  it('меньше белка — меньше калорий; запись хранит исправленные значения, а продукт в базе прежний', async () => {
    await seedUser();
    const curd = find('Творог 5%');
    __state.params = { id: curd.id, meal: 'dinner', grams: '200' };
    await render(<ProductScreen />);
    expect(await screen.findByText('Добавить в ужин, 242 ккал')).toBeTruthy();
    await fireEvent.press(screen.getByText('Изменить'));
    await fireEvent.changeText(screen.getByLabelText('Белки'), '24');
    expect(screen.getByText('Добавить в ужин, 202 ккал')).toBeTruthy(); // −10 г белка = −40 ккал
    expect(screen.getByText('КБЖУ изменены вручную')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Жиры'), '5');
    expect(screen.getByText('Добавить в ужин, 157 ккал')).toBeTruthy(); // −5 г жира = −45 ккал
    await fireEvent.press(screen.getByText('Добавить в ужин, 157 ккал'));
    await screen.findByText('Добавлено');
    const [e] = await entriesForDay(today());
    expect(e.per100).toMatchObject({ protein: 12, fat: 2.5, kcal: 78.5 });
    expect(e.grams).toBe(200);
    expect((await (await getStore()).get<Product>('products', curd.id))!.per100.protein).toBe(17);
  });

  it('при смене граммов исправленные значения масштабируются', async () => {
    await seedUser();
    __state.params = { id: find('Творог 5%').id, meal: 'dinner', grams: '200' };
    await render(<ProductScreen />);
    await fireEvent.press(await screen.findByText('Изменить'));
    await fireEvent.changeText(screen.getByLabelText('Белки'), '24');
    await fireEvent.press(screen.getByText('Готово'));
    await fireEvent.press(screen.getByText('100 г'));
    expect(screen.getByText('Добавить в ужин, 101 ккал')).toBeTruthy();
  });

  it('«Сбросить» возвращает значения базы', async () => {
    await seedUser();
    __state.params = { id: find('Творог 5%').id, meal: 'dinner', grams: '200' };
    await render(<ProductScreen />);
    await fireEvent.press(await screen.findByText('Изменить'));
    await fireEvent.changeText(screen.getByLabelText('Белки'), '0');
    await fireEvent.press(screen.getByText('Сбросить'));
    expect(screen.getByText('Добавить в ужин, 242 ккал')).toBeTruthy();
    expect(screen.queryByText('КБЖУ изменены вручную')).toBeNull();
  });

  it('значения можно править и у уже добавленной записи', async () => {
    await seedUser();
    const e = await addEntry(productItem(find('Творог 5%')), 200, today(), 'snack');
    __state.params = { id: e.id };
    await render(<EntryEdit />);
    await fireEvent.press(await screen.findByText('Изменить'));
    await fireEvent.changeText(screen.getByLabelText('Углев.'), '0');
    await fireEvent.press(screen.getByText('Сохранить'));
    await waitFor(async () => expect(((await (await getStore()).get('foodEntries', e.id)) as FoodEntry).per100.carbs).toBe(0));
    const saved = (await (await getStore()).get('foodEntries', e.id)) as FoodEntry;
    expect(saved.per100.kcal).toBeCloseTo(121 - 12, 0); // −3 г углеводов на 100 г = −12 ккал
  });
});

describe('сканер штрихкода', () => {
  it('до разрешения — понятный экран с кнопкой на всю ширину, после — превью камеры', async () => {
    await render(<Scan />);
    expect(await screen.findByText('Нужен доступ к камере')).toBeTruthy();
    const button = screen.getByText('Разрешить');
    expect(screen.queryByTestId('camera-preview')).toBeNull();
    await fireEvent.press(button);
    expect(await screen.findByTestId('camera-preview')).toBeTruthy();
    expect(screen.getByText('Наведи камеру на штрихкод')).toBeTruthy();
    expect(screen.queryByText('Разрешить')).toBeNull();
  });
});

describe('каталог FatSecret в поиске', () => {
  const hit = { id: '77', name: 'Творог 2%', brand: 'Простоквашино', description: 'Per 100g - Calories: 103kcal | Fat: 2.00g | Carbs: 3.00g | Protein: 18.00g', kcalPer100: 103, per100: { kcal: 103, protein: 18, fat: 2, carbs: 3, fiber: 0 } };
  const fsProduct: Product = { id: 'fs-77', name: 'Творог 2%', brand: 'Простоквашино', unit: 'g', source: 'fatsecret', per100: hit.per100 };

  it('без ключей FatSecret не запрашивается', async () => {
    const search = jest.spyOn(FatSecret, 'searchFatSecret');
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог');
    await waitFor(() => expect(screen.getAllByText(/Творог/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Найдено/)).toBeNull();
    expect(search).not.toHaveBeenCalled();
    search.mockRestore();
  });

  it('уточнение запроса меняет список продуктов', async () => {
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог');
    await waitFor(() => expect(screen.getByText('Творог 9%')).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText('Поиск продукта'), 'творог 5');
    await waitFor(() => expect(screen.queryByText('Творог 9%')).toBeNull());
    expect(screen.getByText('Творог 5%')).toBeTruthy();
  });

  it('с ключами результаты появляются с пометкой источника, выбор сохраняет продукт и открывает его', async () => {
    jest.spyOn(FatSecret, 'getKeys').mockResolvedValue({ clientId: 'id', clientSecret: 'secret' });
    jest.spyOn(FatSecret, 'searchFatSecret').mockResolvedValue([hit]);
    jest.spyOn(FatSecret, 'getFatSecretProduct').mockResolvedValue(fsProduct);
    __state.params = { tab: 'search', meal: 'lunch' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог');
    const row = await screen.findByLabelText(/Творог 2%, Простоквашино/, undefined, { timeout: 3000 });
    expect(row).toBeTruthy();
    expect(screen.getByText(/База продуктов: .*FatSecret/)).toBeTruthy();
    await fireEvent.press(row);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/food/product/[id]', params: expect.objectContaining({ id: 'fs-77' }) }));
    expect(await (await getStore()).get('products', 'fs-77')).toMatchObject({ source: 'fatsecret', per100: { protein: 18 } });
    jest.restoreAllMocks();
  });

  it('уже сохранённый продукт FatSecret не дублируется в выдаче', async () => {
    await saveProduct(fsProduct);
    jest.spyOn(FatSecret, 'getKeys').mockResolvedValue({ clientId: 'id', clientSecret: 'secret' });
    jest.spyOn(FatSecret, 'searchFatSecret').mockResolvedValue([hit]);
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог 2');
    await waitFor(() => expect(FatSecret.searchFatSecret).toHaveBeenCalled(), { timeout: 3000 });
    await waitFor(() => expect(screen.getByLabelText(/Творог 2%, Простоквашино/)).toBeTruthy());
    expect(screen.getAllByLabelText(/Творог 2%, Простоквашино/)).toHaveLength(1);
    expect(screen.queryByText(/FatSecret, на 100 г/)).toBeNull();
    jest.restoreAllMocks();
  });

  it('фильтр «только моё» прячет встроенный творог', async () => {
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог 5');
    await waitFor(() => expect(screen.getByText('Творог 5%')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Фильтры'));
    await fireEvent.press(await screen.findByText('Только моё'));
    await waitFor(() => expect(screen.queryByText('Творог 5%')).toBeNull());
  });

  it('подборка «Белок» показывает встроенный творог', async () => {
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.press(await screen.findByText('Белок'));
    expect(await screen.findByText('Творог 5%')).toBeTruthy();
    expect(screen.queryByText('Йогурт греческий 2%')).toBeNull();
  });

  it('фильтр и подборка не перегружают экран: значок и две кнопки', async () => {
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    expect(await screen.findByLabelText('Фильтры')).toBeTruthy();
    expect(screen.getByText('Белок')).toBeTruthy();
    expect(screen.getByText('Избранное')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Фильтры'));
    expect(await screen.findByText('Белок от 15 г')).toBeTruthy();
    await fireEvent.press(screen.getByText('Белок от 15 г'));
    expect(screen.getByLabelText('Фильтры включены')).toBeTruthy();
  });

  it('ошибка FatSecret не пугает пользователя, локальные результаты остаются', async () => {
    jest.spyOn(FatSecret, 'getKeys').mockResolvedValue({ clientId: 'id', clientSecret: 'secret' });
    jest.spyOn(FatSecret, 'searchFatSecret').mockRejectedValue(new FatSecret.FatSecretError('auth', 'FatSecret не принял ключи. Проверь Client ID и Client Secret'));
    __state.params = { tab: 'search' };
    await render(<FoodSearch />);
    await fireEvent.changeText(await screen.findByLabelText('Поиск продукта'), 'творог');
    await waitFor(() => expect(FatSecret.searchFatSecret).toHaveBeenCalled(), { timeout: 3000 });
    expect(screen.queryByText(/FatSecret не принял/)).toBeNull();
    expect(screen.getAllByText(/Творог/).length).toBeGreaterThan(0);
    jest.restoreAllMocks();
  });
});
