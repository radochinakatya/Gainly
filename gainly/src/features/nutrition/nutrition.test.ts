import { MemoryStore } from '../../shared/db/memoryStore';
import { BASE_PRODUCTS } from '../../shared/db/seed/products';
import { getStore, setStore } from '../../shared/db/store';
import type { Dish, Product, Recipe } from '../../shared/db/types';
import { addDays, today } from '../../shared/lib/dates';
import { fromOff, lookupBarcode, searchOff } from './api/openFoodFacts';
import { saveProfile } from '../profile/repo';
import { saveMeasurement } from '../progress/repo';
import { loadDiary, pickSuggestions, restText } from './diary';
import { draftFromSuggestion, joinDates } from './picker';
import {
  addDish,
  addEntry,
  copyDay,
  copyMeal,
  deleteEntry,
  entriesForDay,
  getRecipe,
  makeEntry,
  productItem,
  recentItems,
  recipeItem,
  saveDish,
  saveProduct,
  saveRecipe,
  searchProducts,
  suggestDish,
  updateEntry,
} from './repo';

const find = (name: string) => BASE_PRODUCTS.find((p) => p.name === name)!;
const curd = productItem(find('Творог 5%'));
const banana = productItem(find('Банан'));

beforeEach(async () => {
  setStore(new MemoryStore());
  await (await getStore()).putMany('products', BASE_PRODUCTS);
});

describe('дневник: записи', () => {
  it('запись хранит КБЖУ на момент добавления, правка продукта прошлое не меняет', async () => {
    const p: Product = { ...find('Творог 5%'), id: 'mine', source: 'custom' };
    await saveProduct(p);
    const e = await addEntry(productItem(p), 200, today(), 'dinner');
    await saveProduct({ ...p, per100: { ...p.per100, kcal: 999 } });
    const [saved] = await entriesForDay(today());
    expect(saved.per100.kcal).toBe(121);
    expect(saved.id).toBe(e.id);
  });

  it('правка граммов и удаление', async () => {
    const e = await addEntry(curd, 100, today(), 'snack');
    await updateEntry({ ...e, grams: 150, meal: 'dinner' });
    expect((await entriesForDay(today()))[0]).toMatchObject({ grams: 150, meal: 'dinner' });
    await deleteEntry(e.id);
    expect(await entriesForDay(today())).toHaveLength(0);
  });

  it('рецепт: после добавления счётчик «готовила N раз» растёт', async () => {
    const r: Recipe = { id: 'r1', name: 'Сырники', ingredients: [{ productId: 'x', name: 'Творог', per100: curd.per100, grams: 400 }], cookedWeight: 400, portionGrams: 150, weighed: true, cooked: 5 };
    await saveRecipe(r);
    await addEntry(recipeItem(r), 150, today(), 'breakfast');
    expect((await getRecipe('r1'))?.cooked).toBe(6);
  });

  it('«Ужин как вчера» и «Скопировать день»', async () => {
    const y = addDays(today(), -1);
    await addEntry(curd, 100, y, 'dinner');
    await addEntry(banana, 120, y, 'breakfast');
    expect(await copyMeal(y, today(), 'dinner')).toBe(1);
    expect((await entriesForDay(today())).map((e) => e.meal)).toEqual(['dinner']);
    expect(await copyDay(y, today())).toBe(2);
    expect(await entriesForDay(today())).toHaveLength(3);
    expect(await entriesForDay(y)).toHaveLength(2); // исходный день не тронут
  });

  it('блюдо попадает в дневник отдельными строками', async () => {
    const dish: Dish = { id: 'd1', name: 'Мой завтрак', meal: 'breakfast', askGrams: false, items: [
      { kind: 'product', refId: curd.refId, name: curd.name, unit: 'g', per100: curd.per100, grams: 200 },
      { kind: 'product', refId: banana.refId, name: banana.name, unit: 'g', per100: banana.per100, grams: 120 },
    ] };
    await saveDish(dish);
    const entries = await addDish(dish, today(), 'breakfast', { 1: 100 });
    expect(entries.map((e) => e.grams)).toEqual([200, 100]);
    expect(await entriesForDay(today())).toHaveLength(2);
  });
});

describe('поиск и недавнее', () => {
  it('ищет без учёта регистра и ё/е, слова в любом порядке', async () => {
    const names = (await searchProducts('ТВОРОГ 5')).map((p) => p.name);
    expect(names[0]).toBe('Творог 5%');
    expect((await searchProducts('грудка куриная')).map((p) => p.name)).toContain('Куриная грудка запечённая');
    expect(await searchProducts('нет такого продукта')).toEqual([]);
  });

  it('недавнее: чаще всего на этот приём пищи', async () => {
    for (let i = 0; i < 3; i++) await addEntry(curd, 100, addDays(today(), -i), 'dinner');
    await addEntry(banana, 100, today(), 'breakfast');
    const dinner = await recentItems('dinner');
    expect(dinner.forMeal).toBe(true);
    expect(dinner.items.map((i) => i.name)).toEqual(['Творог 5%']);
    const noMeal = await recentItems('lunch');
    expect(noMeal.forMeal).toBe(false); // на обед истории нет — показываем общую
    expect(noMeal.items[0].name).toBe('Творог 5%');
  });
});

describe('«Сохранить как блюдо?»', () => {
  it('три одинаковых завтрака за неделю → подсказка со средними граммами', async () => {
    for (const [i, g] of [[0, 250], [1, 240], [2, 260]] as const) {
      const d = addDays(today(), -i);
      await addEntry(curd, g, d, 'breakfast');
      await addEntry(banana, 120, d, 'breakfast');
    }
    const s = await suggestDish();
    expect(s).toMatchObject({ meal: 'breakfast', days: 3 });
    expect(s?.items.find((i) => i.name === 'Творог 5%')?.grams).toBe(250);
    expect(draftFromSuggestion(s!).note).toMatch(/^Собрано из 3 завтраков/);
  });
  it('два раза — рано; сохранённое блюдо подсказку убирает', async () => {
    for (let i = 0; i < 2; i++) {
      await addEntry(curd, 100, addDays(today(), -i), 'lunch');
      await addEntry(banana, 100, addDays(today(), -i), 'lunch');
    }
    expect(await suggestDish()).toBeUndefined();
    await addEntry(curd, 100, addDays(today(), -2), 'lunch');
    await addEntry(banana, 100, addDays(today(), -2), 'lunch');
    const s = await suggestDish();
    expect(s).toBeDefined();
    await saveDish({ id: 'd', name: 'Обед', meal: 'lunch', askGrams: false, items: s!.items });
    expect(await suggestDish()).toBeUndefined();
  });
  it('даты: «27, 28 и 29 октября»', () => {
    expect(joinDates(['2026-10-27', '2026-10-28', '2026-10-29'])).toBe('27, 28 и 29 октября');
  });
});

describe('экран «Питание»: сводка дня', () => {
  it('считает съеденное, приёмы пищи и подсказку по белку', async () => {
    await saveProfile({ name: 'Анна', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: new Date().toISOString() });
    await saveMeasurement(today(), { weightKg: 61.4 });
    await addEntry(banana, 120, today(), 'breakfast');
    const d = await loadDiary(today(), new Date(2026, 9, 29, 19, 30));
    expect(d.norm.kcal).toBe(1750);
    expect(Math.round(d.eaten.kcal)).toBe(134);
    expect(d.meals.find((m) => m.meal === 'breakfast')?.entries).toHaveLength(1);
    expect(d.suggestMeal).toBe('dinner');
    expect(d.fiberNorm).toBe(25);
  });
  it('подсказки: при нехватке белка — только белковые, влезающие в калории', () => {
    const fat = productItem(find('Масло оливковое'));
    expect(pickSuggestions([fat, curd], 30, 600)).toMatchObject({ forProtein: true, items: [{ name: 'Творог 5%' }] });
    expect(pickSuggestions([fat], 0, 600).forProtein).toBe(false);
  });
  it('restText', () => {
    expect([restText(92, 120), restText(120, 120), restText(125, 120)]).toEqual(['ещё 28 г', 'норма', 'больше на 5 г']);
  });
  it('makeEntry не мутирует продукт', () => {
    const e = makeEntry(curd, 100, today(), 'lunch');
    expect(e.per100).toEqual(curd.per100);
  });
});

describe('Open Food Facts', () => {
  const offBody = { products: [
    { code: '4600', product_name: 'Творог', brands: 'Бренд, Другой', nutriments: { 'energy-kcal_100g': 121, proteins_100g: 17, fat_100g: 5, carbohydrates_100g: 3 } },
    { code: '1', product_name: '', nutriments: {} },
    { code: '2', product_name: 'Без калорий', nutriments: {} },
  ] };
  const fake = (body: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 500, json: async () => body })) as never;

  it('разбирает карточки и отбрасывает пустые', async () => {
    const list = await searchOff('творог', { fetchImpl: fake(offBody) });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'off-4600', brand: 'Бренд', source: 'off', per100: { kcal: 121, protein: 17, fat: 5, carbs: 3 } });
  });
  it('килоджоули пересчитываются в килокалории', () => {
    expect(fromOff({ product_name: 'X', nutriments: { energy_100g: 418.4 } })?.per100.kcal).toBe(100);
  });
  it('ошибка сервера пробрасывается, штрихкод не найден → null', async () => {
    await expect(searchOff('x', { fetchImpl: fake({}, false) })).rejects.toThrow();
    expect(await lookupBarcode('0', { fetchImpl: fake({ status: 0 }) })).toBeNull();
  });
});
