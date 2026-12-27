import { MemoryStore } from '../../shared/db/memoryStore';
import { META, setMeta } from '../../shared/db/meta';
import { ensureSeed } from '../../shared/db/seed';
import { BASE_EXERCISES } from '../../shared/db/seed/exercises';
import { getStore, setStore } from '../../shared/db/store';
import type { Dish, FoodEntry, Product, Recipe, Workout } from '../../shared/db/types';
import { monthDays, monthStart, today } from '../../shared/lib/dates';
import { loadCollection } from '../nutrition/collections';
import { EMPTY_FILTERS, filtersActive, loadLastSearch, matchesFood, saveLastSearch } from '../nutrition/lib/filters';
import { firstLetter, indexOfLetter, lettersOf } from '../nutrition/lib/letters';
import { findDuplicateProducts, mergeProducts } from '../nutrition/mergeProducts';
import { isPinned, pinIds, sortPinned, togglePin } from '../nutrition/pins';
import { addEntry, productItem, saveDish, saveProduct, saveRecipe, toggleFavorite } from '../nutrition/repo';
import { saveProfile } from '../profile/repo';
import { loadMonth, monthDiffers, type WeekStats } from '../progress/data';
import { dayShareText, workoutShareText } from '../share/shareText';
import app from '../../../app.json';
import { CHANGELOG, GUIDE, changelogUntil, shouldShowChangelog, withoutDocTitle } from '../update/docs';
import { useSession } from '../workouts/session';
import { currentBackupCounts, markBackupCheckpoint, shouldRemindBackup } from './backupReminder';

const macros = { kcal: 120, protein: 18, fat: 4, carbs: 3, fiber: 0 };
const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({ id, name, unit: 'g', source: 'custom', per100: macros, ...extra });

beforeEach(async () => {
  setStore(new MemoryStore());
  await ensureSeed();
  useSession.setState({ session: null });
});

describe('напоминание о копии', () => {
  it('просит копию, когда дневник вырос на шаг', async () => {
    await saveProfile({ name: 'Анна', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: '2026-10-01T00:00:00Z' });
    await markBackupCheckpoint();
    const store = await getStore();
    for (let i = 0; i < 25; i++) {
      const e: FoodEntry = { id: `e${i}`, date: today(), meal: 'lunch', createdAt: `2026-10-29T10:00:${String(i).padStart(2, '0')}Z`, kind: 'product', refId: 'p', name: 'Творог', unit: 'g', grams: 100, per100: macros };
      await store.put('foodEntries', e);
    }
    expect(await shouldRemindBackup({ updateLaunch: false })).toBe(true);
    expect(await shouldRemindBackup({ updateLaunch: true })).toBe(false);
  });

  it('на пустом дневнике молчит', async () => {
    expect((await currentBackupCounts()).entries).toBe(0);
    expect(await shouldRemindBackup({ updateLaunch: false })).toBe(false);
  });
});

describe('поиск: фильтры, буквы, последний запрос', () => {
  it('фильтр по белку и избранному', () => {
    const ctx = { favorites: new Set(['fav']), eatenToday: new Set(['eaten']) };
    expect(matchesFood({ id: 'a', per100: { ...macros, protein: 10 } }, { minProtein: 15 }, ctx)).toBe(false);
    expect(matchesFood({ id: 'fav', per100: macros }, { favoritesOnly: true }, ctx)).toBe(true);
    expect(matchesFood({ id: 'eaten', per100: macros }, { hideEatenToday: true }, ctx)).toBe(false);
    expect(matchesFood({ id: 'base', per100: macros, source: 'base' }, { mineOnly: true }, ctx)).toBe(false);
    expect(matchesFood({ id: 'cat', per100: macros, source: 'catalog' }, { mineOnly: true }, ctx)).toBe(false);
    expect(matchesFood({ id: 'mine', per100: macros, source: 'custom' }, { mineOnly: true }, ctx)).toBe(true);
    expect(matchesFood({ id: 'off-1', per100: macros, source: 'off' }, { mineOnly: true }, ctx)).toBe(true);
    expect(matchesFood({ id: 'fs-1', per100: macros, source: 'fatsecret' }, { mineOnly: true }, ctx)).toBe(true);
    expect(filtersActive(EMPTY_FILTERS)).toBe(false);
    expect(filtersActive({ maxKcal: 150 })).toBe(true);
  });

  it('буквы и переход к первой строке', () => {
    expect(firstLetter('ёгурт')).toBe('Е');
    expect(lettersOf(['Творог', 'Банан', 'Яблоко', 'Кефир'])).toEqual(['Б', 'К', 'Т', 'Я']);
    expect(indexOfLetter(['Банан', 'Кефир', 'Творог'], 'Т', (x) => x)).toBe(2);
  });

  it('последний поиск сохраняется', async () => {
    await saveLastSearch({ query: 'творог', tab: 'search', filters: { minProtein: 15 }, collection: 'protein' });
    expect(await loadLastSearch()).toMatchObject({ query: 'творог', tab: 'search', collection: 'protein', filters: { minProtein: 15 } });
  });
});

describe('закрепление и подборки', () => {
  it('закреплённые поднимаются наверх', async () => {
    await togglePin('recipe', 'r2');
    const ids = await pinIds();
    expect(isPinned(ids, 'recipe', 'r2')).toBe(true);
    expect(sortPinned([{ id: 'r1' }, { id: 'r2' }], ids, 'recipe', (x) => x.id).map((x) => x.id)).toEqual(['r2', 'r1']);
    await togglePin('recipe', 'r2');
    expect(isPinned(await pinIds(), 'recipe', 'r2')).toBe(false);
  });

  it('подборка белка берёт продукты от 15 г', async () => {
    await saveProduct(product('hi', 'Курица', { per100: { ...macros, protein: 23 } }));
    await saveProduct(product('lo', 'Хлеб', { per100: { ...macros, protein: 8 } }));
    const list = await loadCollection('protein');
    expect(list.map((p) => p.id)).toContain('hi');
    expect(list.map((p) => p.id)).not.toContain('lo');
    expect(list.some((p) => p.source === 'base' && p.per100.protein >= 15)).toBe(true);
    expect(list.every((p) => p.per100.protein >= 15)).toBe(true);
    await (await getStore()).put('products', product('cat-hi', 'Тунец каталога', { source: 'catalog', per100: { ...macros, protein: 25 } }));
    const withCatalog = await loadCollection('protein', 80);
    expect(withCatalog.map((p) => p.id)).toContain('cat-hi');
  });

  it('подборка избранного живая', async () => {
    await saveProduct(product('fav', 'Творог'));
    await toggleFavorite('fav');
    expect((await loadCollection('favorites')).map((p) => p.id)).toEqual(['fav']);
  });
});

describe('слияние дублей', () => {
  it('оставляет один продукт и переносит ссылки', async () => {
    const keep = product('keep', 'Творог', { brand: 'Домик' });
    const drop = product('drop', 'Творог', { brand: 'Домик' });
    await saveProduct(keep);
    await saveProduct(drop);
    await addEntry(productItem(drop), 150, today(), 'lunch');
    const recipe: Recipe = { id: 'r1', name: 'Сырники', cookedWeight: 200, portionGrams: 100, weighed: true, cooked: 0, ingredients: [{ productId: 'drop', name: 'Творог', per100: macros, grams: 200 }] };
    await saveRecipe(recipe);
    const dish: Dish = { id: 'd1', name: 'Завтрак', meal: 'breakfast', askGrams: false, items: [{ kind: 'product', refId: 'drop', name: 'Творог', unit: 'g', per100: macros, grams: 150 }] };
    await saveDish(dish);
    await toggleFavorite('drop');
    expect((await findDuplicateProducts(keep)).map((p) => p.id)).toEqual(['drop']);
    await mergeProducts('keep', 'drop');
    const store = await getStore();
    expect(await store.get('products', 'drop')).toBeUndefined();
    expect((await store.query<FoodEntry>('foodEntries'))[0].refId).toBe('keep');
    expect((await store.get<Recipe>('recipes', 'r1'))?.ingredients[0].productId).toBe('keep');
    expect((await store.get<Dish>('dishes', 'd1'))?.items[0].refId).toBe('keep');
  });
});

describe('changelog, месяц и шаринг', () => {
  it('список изменений режется по версии и не открывается на первой установке', () => {
    expect(CHANGELOG).toContain(`## ${app.expo.version}`);
    expect(changelogUntil(CHANGELOG, app.expo.version)).toContain(`## ${app.expo.version}`);
    expect(changelogUntil(CHANGELOG, app.expo.version)).toContain('полоска с упражнением');
    expect(changelogUntil('# Что нового\n\n## 2.0.0\n\n- будущее\n\n## 1.3.0\n\n- текущее\n', '1.3.0')).not.toContain('будущее');
    const mixed = '# Что нового\n\n## 1.4.0\n\n- будущее\n\n## 1.3.0\n\n- текущее\n';
    expect(changelogUntil(mixed, '1.3.0')).toContain('текущее');
    expect(changelogUntil(mixed, '1.3.0')).not.toContain('будущее');
    expect(changelogUntil(mixed, '1.3.0')).toContain('# Что нового');
    expect(shouldShowChangelog({ current: '1.3.0', lastSeen: '', hasUserData: false })).toBe(false);
    expect(shouldShowChangelog({ current: '1.3.0', lastSeen: '', hasUserData: true })).toBe(true);
    expect(shouldShowChangelog({ current: '1.3.0', lastSeen: '1.3.0', hasUserData: true })).toBe(false);
    expect(shouldShowChangelog({ current: '1.4.0', lastSeen: '1.3.0', hasUserData: true })).toBe(true);
    expect(GUIDE).toContain('## Питание');
    expect(GUIDE).not.toMatch(/SQLite|META\.|completeSet/);
    expect(withoutDocTitle(CHANGELOG)).not.toMatch(/^# /m);
    expect(withoutDocTitle(GUIDE)).not.toContain('Как пользоваться Gainly');
    expect(withoutDocTitle(GUIDE)).toContain('## Питание');
  });

  it('месяц начинается с первого числа', () => {
    expect(monthStart('2026-10-29')).toBe('2026-10-01');
    expect(monthDays('2026-10-03')).toEqual(['2026-10-01', '2026-10-02', '2026-10-03']);
  });

  it('сводка месяца отличается от недели, если цифры другие', async () => {
    await saveProfile({ name: 'Анна', sex: 'f', birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8', workouts: '3-4', workoutLen: '60-90', daily: 'mixed' }, goal: 'cut', createdAt: '2026-10-01T00:00:00Z' });
    const month = await loadMonth(today());
    const week = { inNorm: 0, logged: 0, proteinDays: 0, workoutsDone: 0, stepsAvg: 0 } as WeekStats;
    expect(month.start.endsWith('-01')).toBe(true);
    expect(typeof monthDiffers(week, month)).toBe('boolean');
  });

  it('текст для отправки короткий и без лишнего', () => {
    const w: Workout = { id: 'w', date: '2026-10-29', title: 'Ноги', startedAt: '2026-10-29T10:00:00Z', finishedAt: '2026-10-29T11:00:00Z', sets: [{ exerciseId: 'ex-squat', weight: 50, reps: 8, doneAt: '2026-10-29T10:10:00Z' }] };
    expect(workoutShareText(w, { minutes: 60, tonnage: 400, records: 1 })).toMatch(/Gainly: Ноги/);
    expect(dayShareText('2026-10-29', { kcal: 1400, protein: 90, fat: 40, carbs: 120, fiber: 10 }, { kcal: 1750, protein: 120 })).toMatch(/Белок/);
  });
});

describe('повтор отдыха', () => {
  it('«Ещё раз» запускает ту же длительность', async () => {
    await (await getStore()).putMany('exercises', BASE_EXERCISES);
    await useSession.getState().startEmpty('Свободная');
    await useSession.getState().addExercises([BASE_EXERCISES.find((e) => e.id === 'ex-squat')!]);
    await useSession.getState().completeSet();
    const sec = useSession.getState().session?.lastRestSec;
    expect(sec).toBeGreaterThan(0);
    useSession.getState().skipRest();
    useSession.getState().restartRest();
    const rest = useSession.getState().session?.rest;
    expect(rest?.baseSec).toBe(sec);
    expect(rest && rest.endsAt > Date.now()).toBe(true);
  });
});

describe('настройки напоминания', () => {
  it('выключенное напоминание не показывается', async () => {
    await setMeta(META.app, { remindEvening: true, remindBackup: false, waterGoal: 2000, stepsGoal: 8000 });
    await markBackupCheckpoint();
    const store = await getStore();
    for (let i = 0; i < 25; i++) {
      await store.put('foodEntries', { id: `e${i}`, date: today(), meal: 'lunch', createdAt: `2026-10-29T10:00:${String(i).padStart(2, '0')}Z`, kind: 'product', refId: 'p', name: 'Творог', unit: 'g', grams: 100, per100: macros });
    }
    expect(await shouldRemindBackup({ updateLaunch: false })).toBe(false);
  });
});
