import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoRouter from 'expo-router';
import { addEntry, productItem } from '../features/nutrition/repo';
import { finishOnboarding, useOnboarding } from '../features/profile/onboarding';
import { getProfile, refreshNorm, saveProfile } from '../features/profile/repo';
import { buildBackup } from '../features/data/backup';
import * as Photos from '../features/progress/photos';
import { saveMeasurement } from '../features/progress/repo';
import { activatePlan, emptyPlan, finishedWorkouts } from '../features/workouts/repo';
import { useSession } from '../features/workouts/session';
import { MemoryStore } from '../shared/db/memoryStore';
import { ensureSeed } from '../shared/db/seed';
import { BASE_PRODUCTS } from '../shared/db/seed/products';
import { getStore, setStore } from '../shared/db/store';
import { addDays, today, weekdayIndex } from '../shared/lib/dates';
import { useToast } from '../shared/ui/Toast/Toast';
import Food from '../app/(tabs)/food';
import Today from '../app/(tabs)/index';
import Progress from '../app/(tabs)/progress';
import Workouts from '../app/(tabs)/workouts';
import ActiveWorkout from '../app/workouts/active';
import Habits from '../app/habits';
import Measure from '../app/measure';
import OnboardingAbout from '../app/onboarding/about';
import OnboardingActivity from '../app/onboarding/activity';
import OnboardingGoal from '../app/onboarding/goal';
import OnboardingNorm from '../app/onboarding/norm';
import ProductScreen from '../app/food/product/[id]';
import Settings from '../app/settings';
import ChangelogScreen from '../app/settings/changelog';
import GuideScreen from '../app/settings/guide';
import { LaunchNotes } from '../features/update/LaunchNotes';
import { META, setMeta } from '../shared/db/meta';
import WorkoutDone from '../app/workouts/done';

const { router, __state } = ExpoRouter as unknown as { router: Record<string, jest.Mock>; __state: { params: Record<string, string> } };
const find = (name: string) => BASE_PRODUCTS.find((p) => p.name === name)!;

const profile = { name: 'Анна', sex: 'f' as const, birthYear: 1999, heightCm: 168, lifestyle: { steps: '6-8' as const, workouts: '3-4' as const, workoutLen: '60-90' as const, daily: 'mixed' as const }, goal: 'cut' as const, createdAt: new Date().toISOString() };

async function seedUser() {
  await saveProfile(profile);
  await saveMeasurement(today(), { weightKg: 61.4 });
}

beforeEach(async () => {
  jest.clearAllMocks();
  __state.params = {};
  setStore(new MemoryStore());
  await ensureSeed();
  useOnboarding.getState().reset();
  useSession.setState({ session: null });
  useToast.getState().hide();
});

const FULL = { name: 'Анна', sex: 'f' as const, birthYear: 1999, heightCm: 168, weightKg: 61.4, lifestyle: { steps: '6-8' as const, workouts: '3-4' as const, workoutLen: '60-90' as const, daily: 'mixed' as const }, goal: 'cut' as const, deficit: 15, consent: true };

describe('онбординг: 4 шага', () => {
  it('«о себе»: пустая форма не пускает дальше и подсказывает, что не так', async () => {
    await render(<OnboardingAbout />);
    expect(screen.getByText('Давай знакомиться')).toBeTruthy();
    expect(screen.getByText('1 из 4')).toBeTruthy();
    await fireEvent.press(screen.getByText('Дальше'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByText('Напиши, как к тебе обращаться')).toBeTruthy();
  });

  it('«о себе»: нереальные значения отклоняются (возраст 18–80, рост 130–220, вес 30–250)', async () => {
    await render(<OnboardingAbout />);
    await fireEvent.changeText(screen.getByLabelText('Как к тебе обращаться'), 'Анна');
    await fireEvent.changeText(screen.getByLabelText('Год рождения'), '1');
    await fireEvent.changeText(screen.getByLabelText('Рост, см'), '16');
    await fireEvent.changeText(screen.getByLabelText('Вес, кг'), '6');
    await fireEvent.press(screen.getByText('Дальше'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByText('Возраст от 18 до 80 лет')).toBeTruthy();
    expect(screen.getByText('Рост от 130 до 220 см')).toBeTruthy();
    expect(screen.getByText('Вес от 30 до 250 кг')).toBeTruthy();
  });

  it('«о себе»: заполненная форма ведёт на «активность»', async () => {
    await render(<OnboardingAbout />);
    await fireEvent.changeText(screen.getByLabelText('Как к тебе обращаться'), 'Анна');
    await fireEvent.changeText(screen.getByLabelText('Год рождения'), '1999');
    await fireEvent.changeText(screen.getByLabelText('Рост, см'), '168');
    await fireEvent.changeText(screen.getByLabelText('Вес, кг'), '61,4');
    await fireEvent.press(screen.getByText('Дальше'));
    expect(router.push).toHaveBeenCalledWith('/onboarding/activity');
    expect(useOnboarding.getState().draft).toMatchObject({ name: 'Анна', birthYear: 1999, heightCm: 168, weightKg: 61.4 });
  });

  it('«активность»: шаги, тренировки и день попадают в черновик, длительность скрыта без тренировок', async () => {
    await render(<OnboardingActivity />);
    expect(screen.getByText('Сколько шагов в день в среднем')).toBeTruthy();
    expect(screen.getByText('25 тыс. и больше')).toBeTruthy();
    await fireEvent.press(screen.getByText('10–12 тыс.'));
    await fireEvent.press(screen.getByText('5 и больше'));
    await fireEvent.press(screen.getByText('1,5–2 часа'));
    await fireEvent.press(screen.getByText('Большую часть дня на ногах'));
    expect(useOnboarding.getState().draft.lifestyle).toEqual({ steps: '10-12', workouts: '5+', workoutLen: '90-120', daily: 'stand' });
    await fireEvent.press(screen.getByText('Не тренируюсь'));
    expect(screen.queryByText('Сколько длится одна тренировка')).toBeNull();
    await fireEvent.press(screen.getByText('Дальше'));
    expect(router.push).toHaveBeenCalledWith('/onboarding/goal');
  });

  it('«цель»: без подтверждения 18+ идти дальше нельзя, дефицит выбирается', async () => {
    await render(<OnboardingGoal />);
    await fireEvent.press(screen.getByText('Посчитать норму'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByText('Умеренный, −15%')).toBeTruthy();
    await fireEvent.press(screen.getByText('Заметный, −20%'));
    expect(useOnboarding.getState().draft.deficit).toBe(20);
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByText('Посчитать норму'));
    expect(router.push).toHaveBeenCalledWith('/onboarding/norm');
    await fireEvent.press(screen.getByText('Рекомпозиция'));
    expect(screen.queryByText('Какой дефицит калорий')).toBeNull();
  });

  it('«твоя норма»: расчёт по шагам и сохранение профиля, роста и веса в базу', async () => {
    useOnboarding.getState().set(FULL);
    await render(<OnboardingNorm />);
    expect(screen.getByText('Твоя норма на день')).toBeTruthy();
    expect(screen.getByText('4 из 4')).toBeTruthy();
    expect(screen.getByText(/^1\s750$/)).toBeTruthy();
    for (const t of ['125 г', '60 г', '180 г', 'Как посчитано', '1 368 ккал', '\\+245 ккал', '\\+161 ккал', '\\+96 ккал', '2 057 ккал']) expect(screen.getAllByText(new RegExp(t.replace(/ /g, '\\s'))).length).toBeGreaterThan(0);
    expect(screen.getByText(/Для рекомпозиции норма была бы 1\s950 ккал и 110 г белка/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Начать'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    const profile = await getProfile();
    expect(profile).toMatchObject({ name: 'Анна', goal: 'cut', birthYear: 1999, heightCm: 168, deficit: 15 });
    expect(profile?.norm).toEqual({ kcal: 1750, protein: 125, fat: 60, carbs: 180 });
    expect(profile?.lifestyle).toEqual(FULL.lifestyle);
    expect(await (await getStore()).get('measurements', today())).toMatchObject({ weightKg: 61.4 });
  });

  describe('после онбординга показываются введённые данные, а не заглушки', () => {
    const typed = { ...FULL, name: 'Мария', heightCm: 172, weightKg: 70, birthYear: 1990 };

    it('профиль: имя, рост, вес и возраст как введены, калории не отрицательные', async () => {
      await finishOnboarding(typed);
      await render(<Settings />);
      expect(await screen.findByText('Мария')).toBeTruthy();
      expect(screen.getByText('172 см')).toBeTruthy();
      expect(screen.getByText(/70,0 кг/)).toBeTruthy();
      expect(screen.getByText(/36 лет/)).toBeTruthy();
      expect(screen.queryByText(/−\s?\d[\d\s]*\s?ккал/)).toBeNull();
    });

    it('главный экран: есть остаток калорий и нет «больше нормы»', async () => {
      await finishOnboarding(typed);
      await render(<Today />);
      expect(await screen.findByText('Мой день')).toBeTruthy();
      expect(screen.getByText('Осталось на сегодня')).toBeTruthy();
      expect(screen.queryByText(/Больше нормы/)).toBeNull();
      expect(screen.getByText(/70,0/)).toBeTruthy();
    });
  });

  it('«Задать норму вручную» сохраняет данные и открывает настройки со шторкой', async () => {
    useOnboarding.getState().set(FULL);
    await render(<OnboardingNorm />);
    await fireEvent.press(screen.getByText('Задать норму вручную'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/settings?manual=1'));
    expect((await getProfile())?.heightCm).toBe(168);
  });

  it('если анкета не заполнена, данные не пишутся в базу и пользователь видит ошибку', async () => {
    useOnboarding.getState().set({ ...FULL, heightCm: null });
    await render(<OnboardingNorm />);
    await fireEvent.press(screen.getByText('Начать'));
    await waitFor(() => expect(useToast.getState().message).toBe('Не получилось сохранить данные'));
    expect(router.replace).not.toHaveBeenCalled();
    expect(await getProfile()).toBeNull();
  });
});

describe('«Сегодня» 2.1', () => {
  it('остаток, кольцо, плитки и подсказка по белку считаются из дневника', async () => {
    await seedUser();
    const curd = productItem(find('Творог 5%'));
    await addEntry(curd, 200, today(), 'breakfast');
    await render(<Today />);
    expect(await screen.findByText('Мой день')).toBeTruthy();
    expect(screen.getByText('Осталось на сегодня')).toBeTruthy();
    expect(screen.getByText(/Норма 1\s750 ккал/)).toBeTruthy();
    expect(screen.getByText(/1\s508/)).toBeTruthy(); // 1750 − 242
    expect(screen.getByText('Шаги')).toBeTruthy();
    expect(screen.getByText('Вода')).toBeTruthy();
    expect(screen.getByText('Вес')).toBeTruthy();
    expect(screen.getByText(/Добери \d+ г белка/)).toBeTruthy();
  });

  it('«+250» добавляет воду и обновляет плитку', async () => {
    await seedUser();
    await render(<Today />);
    await screen.findByText('Вода');
    await fireEvent.press(screen.getByLabelText('Добавить стакан 250 мл'));
    await waitFor(() => expect(screen.getByText(/0,25/)).toBeTruthy());
  });

  it('без плана предлагает свободную тренировку', async () => {
    await seedUser();
    await render(<Today />);
    expect(await screen.findByText('Начать свободную тренировку')).toBeTruthy();
  });

  it('с планом на сегодня показывает баннер как в дизайне', async () => {
    await seedUser();
    const plan = emptyPlan();
    plan.days = [{ id: 'd1', title: 'Ноги и ягодицы', weekdays: [weekdayIndex(today())], time: '18:30', items: [{ exerciseId: 'ex-squat', sets: 3, repsMin: 8, repsMax: 8 }] }];
    await activatePlan(plan);
    await render(<Today />);
    expect(await screen.findByText('Ноги и ягодицы')).toBeTruthy();
    expect(screen.getByText('Сегодня в 18:30, 1 упражнение')).toBeTruthy();
  });
});

describe('вопрос про пересчёт нормы', () => {
  it('вес упал на 2,5 кг: на главной спрашивает, норма меняется только после согласия', async () => {
    await saveProfile(refreshNorm(profile, 61.4));
    await saveMeasurement(addDays(today(), -10), { weightKg: 61.4 });
    await saveMeasurement(today(), { weightKg: 58.9 });
    await render(<Today />);
    expect(await screen.findByText('Пересчитать норму?')).toBeTruthy();
    expect(screen.getByText(/Вес изменился с 61,4 до 58,9 кг/)).toBeTruthy();
    expect(screen.getByText(/Норма 1\s750 ккал/)).toBeTruthy(); // пока прежняя
    await fireEvent.press(screen.getByText('Пересчитать'));
    await waitFor(() => expect(screen.queryByText('Пересчитать норму?')).toBeNull());
    expect((await getProfile())!.norm!.kcal).toBeLessThan(1750);
  });

  it('«Не сейчас» прячет вопрос, норма остаётся прежней', async () => {
    await saveProfile(refreshNorm(profile, 61.4));
    await saveMeasurement(today(), { weightKg: 58.9 });
    await render(<Today />);
    await fireEvent.press(await screen.findByText('Не сейчас'));
    await waitFor(() => expect(screen.queryByText('Пересчитать норму?')).toBeNull());
    expect((await getProfile())!.norm!.kcal).toBe(1750);
  });
});

describe('«Питание» 3.1', () => {
  it('показывает итог дня, четыре приёма пищи и воду', async () => {
    await seedUser();
    await addEntry(productItem(find('Банан')), 120, today(), 'breakfast');
    await render(<Food />);
    expect(await screen.findByText('Питание')).toBeTruthy();
    for (const m of ['Завтрак', 'Обед', 'Перекус', 'Ужин', 'Клетчатка', 'Белки', 'Жиры', 'Углеводы', 'Вода']) expect(screen.getAllByText(m).length).toBeGreaterThan(0);
    expect(screen.getByText('Банан')).toBeTruthy();
    expect(screen.getByText(/120 г, Б 2 Ж 0 У 27/)).toBeTruthy();
  });

  it('нажатие на запись открывает «Изменить запись»', async () => {
    await seedUser();
    const e = await addEntry(productItem(find('Банан')), 120, today(), 'breakfast');
    await render(<Food />);
    await fireEvent.press(await screen.findByLabelText('Изменить: Банан, 120 г'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/food/entry/[id]', params: { id: e.id } });
  });

  it('«Скопировать день» переносит вчерашние записи', async () => {
    await seedUser();
    await addEntry(productItem(find('Творог 5%')), 100, addDays(today(), -1), 'lunch');
    await render(<Food />);
    await fireEvent.press(await screen.findByText('Скопировать день'));
    await waitFor(async () => expect(await (await getStore()).count('foodEntries')).toBe(2));
  });
});

describe('продукт 3.3', () => {
  it('граммы, КБЖУ порции и добавление в дневник', async () => {
    await seedUser();
    const p = find('Творог 5%');
    __state.params = { id: p.id, meal: 'dinner', grams: '200' };
    await render(<ProductScreen />);
    expect(await screen.findByText('Творог 5%')).toBeTruthy();
    expect(screen.getByText('Добавить в ужин, 242 ккал')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Больше на 5 г'));
    expect(screen.getByText('Добавить в ужин, 248 ккал')).toBeTruthy();
    await fireEvent.press(screen.getByText('100 г'));
    expect(screen.getByText('Добавить в ужин, 121 ккал')).toBeTruthy();
    await fireEvent.press(screen.getByText('Добавить в ужин, 121 ккал'));
    await waitFor(() => expect(screen.getByText('Добавлено')).toBeTruthy());
    const rows = await (await getStore()).query<{ id: string; meal: string; grams: number; refId: string }>('foodEntries', {});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ meal: 'dinner', grams: 100, refId: p.id });
    expect(screen.getByText('Через 20 минут спрошу про сытость')).toBeTruthy();
  });

  it('«После добавления останется»: перебор по калориям подсвечивается', async () => {
    await seedUser();
    __state.params = { id: find('Масло оливковое').id, grams: '300' };
    await render(<ProductScreen />);
    expect(await screen.findByText(/перебор/)).toBeTruthy();
  });
});

describe('замер 5.2', () => {
  it('подставляет прошлые значения, сохраняет и показывает путь к достижению', async () => {
    await saveMeasurement(addDays(today(), -7), { weightKg: 61.4, waistCm: 68, hipsCm: 96, chestCm: 88, neckCm: 31 });
    await render(<Measure />);
    expect(await screen.findByDisplayValue('61,4')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Вес: меньше')[0]);
    expect(screen.getByDisplayValue('61,3')).toBeTruthy();
    expect(screen.getByText('−0,1 кг с прошлого замера')).toBeTruthy();
    await fireEvent.press(screen.getByText('Сохранить замер'));
    expect(await screen.findByText('Замер сохранён')).toBeTruthy();
    expect(screen.getByText('2 из 12 до «Архитектора тела»')).toBeTruthy();
    expect(await (await getStore()).get('measurements', today())).toMatchObject({ weightKg: 61.3, waistCm: 68 });
  });
});

describe('замер: вес можно ввести с клавиатуры', () => {
  it('любое число, с запятой и точкой, а не только шаг 0,1', async () => {
    await saveMeasurement(addDays(today(), -7), { weightKg: 61.4 });
    await render(<Measure />);
    const input = await screen.findByLabelText('Вес, кг');
    await fireEvent.changeText(input, '58,7');
    expect(screen.getByText('−2,7 кг с прошлого замера')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Вес: больше')[0]);
    expect(screen.getByDisplayValue('58,8')).toBeTruthy(); // кнопки продолжают от введённого числа
    await fireEvent.changeText(screen.getByLabelText('Вес, кг'), '58.25');
    await fireEvent.press(screen.getByText('Сохранить замер'));
    await screen.findByText('Замер сохранён');
    expect(await (await getStore()).get('measurements', today())).toMatchObject({ weightKg: 58.3 });
  });

  it('пока печатаешь «58,», поле не прыгает, а после ухода с поля возвращается последнее число', async () => {
    await saveMeasurement(addDays(today(), -7), { weightKg: 61.4 });
    await render(<Measure />);
    const input = await screen.findByLabelText('Вес, кг');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '58,');
    expect(screen.getByDisplayValue('58,')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Вес, кг'), '');
    await fireEvent(screen.getByLabelText('Вес, кг'), 'blur');
    expect(screen.getByDisplayValue('58')).toBeTruthy();
  });
});

describe('фото прогресса', () => {
  it('снимок хранится в базе данных, виден на экране и входит в резервную копию', async () => {
    await saveMeasurement(addDays(today(), -7), { weightKg: 61.4 });
    const uri = 'data:image/jpeg;base64,AAAA';
    const spy = jest.spyOn(Photos, 'pickPhoto').mockResolvedValue(uri);
    await render(<Measure />);
    await fireEvent.press(await screen.findByLabelText('Снять фото'));
    expect(await screen.findByLabelText('Убрать фото')).toBeTruthy();
    expect(screen.getByText(/входит в резервную копию/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Сохранить замер'));
    await screen.findByText('Замер сохранён');
    const rows = await (await getStore()).query<{ id: string; date: string; data: string }>('photos', {});
    expect(rows).toHaveLength(1);
    expect(rows[0].date).toBe(today());
    expect(rows[0].data.length).toBeGreaterThan(0);
    const backupPhotos = ((await buildBackup()).tables.photos ?? []) as unknown as { data: string }[];
    expect(backupPhotos).toHaveLength(1);
    expect(backupPhotos[0].data.startsWith('data:image/jpeg;base64,') || backupPhotos[0].data === uri).toBe(true);
    spy.mockRestore();
  });

  it('удаление фото убирает его из базы после сохранения', async () => {
    await saveMeasurement(addDays(today(), -7), { weightKg: 61.4 });
    await Photos.savePhotos(today(), ['data:image/jpeg;base64,BBBB']);
    await render(<Measure />);
    await fireEvent.press(await screen.findByLabelText('Убрать фото'));
    await fireEvent.press(screen.getByText('Сохранить замер'));
    await screen.findByText('Замер сохранён');
    expect(await (await getStore()).count('photos')).toBe(0);
  });
});

describe('привычки 2.3', () => {
  it('вода и шаги встроены, новая привычка создаётся и отмечается', async () => {
    await seedUser();
    await render(<Habits />);
    expect(await screen.findByText('Сегодня 0 из 2')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Добавить 250 мл'));
    await fireEvent.press(screen.getByLabelText('Новая привычка'));
    await fireEvent.changeText(screen.getByLabelText('Название'), 'Витамины');
    await fireEvent.press(screen.getByText('Создать привычку'));
    await waitFor(() => expect(screen.getByText('Витамины')).toBeTruthy());
    expect(screen.getByText('Сегодня 0 из 3')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Витамины' }));
    await waitFor(() => expect(screen.getByText('Сегодня 1 из 3')).toBeTruthy());
    expect(screen.getByText('Последние 12 недель')).toBeTruthy();
  });
});

describe('активная тренировка 4.6', () => {
  const day = { id: 'd1', title: 'Ноги и ягодицы', weekdays: [weekdayIndex(today())], time: '18:30', items: [
    { exerciseId: 'ex-rdl', sets: 2, repsMin: 8, repsMax: 10, startWeight: 40 },
    { exerciseId: 'ex-lunge', sets: 1, repsMin: 12, repsMax: 12, startWeight: 10 },
  ] };

  it('подход → таймер отдыха → следующее упражнение → завершение и итог', async () => {
    await seedUser();
    const plan = { ...emptyPlan(), days: [day] };
    await act(async () => useSession.getState().start(day, plan));
    await render(<ActiveWorkout />);
    expect(screen.getByText('Ноги и ягодицы')).toBeTruthy();
    expect(screen.getByText('Упражнение 1 из 2')).toBeTruthy();
    expect(screen.getByText('Румынская тяга')).toBeTruthy();
    expect(screen.getByText(/Дальше/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Пропустить разминку'));
    await fireEvent.press(screen.getByText('Подход выполнен'));
    expect(await screen.findByText('Отдых, следующий подход через')).toBeTruthy();
    expect(screen.getByText('2:30')).toBeTruthy(); // базовое упражнение
    await fireEvent.press(screen.getByLabelText('Добавить 15 секунд'));
    expect(screen.getByText(/Запомнить на будущее/)).toBeTruthy();
    expect(screen.getByText('Запомнить')).toBeTruthy();
    await fireEvent.press(screen.getByText('Пропустить'));
    expect(screen.getByText('Отдых закончился')).toBeTruthy();
    expect(screen.getByText('Ещё раз')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ещё раз'));
    expect(await screen.findByText('Отдых, следующий подход через')).toBeTruthy();

    await fireEvent.press(screen.getByText('Подход выполнен'));
    expect(await screen.findByText('Следующее упражнение')).toBeTruthy();
    await fireEvent.press(screen.getByText('Следующее упражнение'));
    expect(await screen.findByText('Упражнение 2 из 2')).toBeTruthy();
    expect(screen.getByText('Переход, следующее упражнение через')).toBeTruthy();

    await fireEvent.press(screen.getByText('Пропустить разминку'));
    await fireEvent.press(screen.getByText('Подход выполнен'));
    await fireEvent.press(await screen.findByText('Завершить тренировку'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/workouts/done', params: { id: expect.any(String) } }));
    expect(await finishedWorkouts()).toHaveLength(1);
    expect((await finishedWorkouts())[0].sets).toHaveLength(3);
  });

  it('без активной тренировки — понятная заглушка', async () => {
    await render(<ActiveWorkout />);
    expect(screen.getByText('Тренировка не идёт')).toBeTruthy();
  });
});

describe('«Зал» 4.1 и итог 4.7', () => {
  it('без плана — пустое состояние без ИИ: собрать план или свободная тренировка', async () => {
    await render(<Workouts />);
    expect(await screen.findByText('Плана пока нет')).toBeTruthy();
    expect(screen.queryByText(/ИИ|Qwen/)).toBeNull();
    expect(screen.getByText('Свободная тренировка')).toBeTruthy();
    await fireEvent.press(screen.getByText('Собрать план'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/workouts/day/[id]', params: { id: expect.any(String) } }));
  });

  it('с планом: неделя, баннер дня и список дней', async () => {
    const plan = { ...emptyPlan(), source: 'manual' as const, goal: 'cut' as const, minutes: 60, deloadWeeks: [4, 8], days: [
      { id: 'd1', title: 'Ноги и ягодицы', weekdays: [weekdayIndex(today())], time: '18:30', items: [{ exerciseId: 'ex-squat', sets: 3, repsMin: 8, repsMax: 8, startWeight: 52.5 }] },
      { id: 'd2', title: 'Верх тела', weekdays: [(weekdayIndex(today()) + 2) % 7], time: '18:30', items: [] },
    ] };
    await activatePlan(plan);
    await render(<Workouts />);
    expect(await screen.findByText('Тренировки')).toBeTruthy();
    expect(screen.getByText(/Мой план, неделя 1/)).toBeTruthy();
    expect(screen.queryByText(/из 8/)).toBeNull();
    expect(screen.getByText(/Снижение веса, 2 дня по 60 мин/)).toBeTruthy();
    expect(screen.getAllByText('Начать').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('Дни плана'));
    expect(screen.getByText('Верх тела')).toBeTruthy();
    expect(screen.getByText(/присед со штангой 52,5 кг/)).toBeTruthy();
  });

  it('итог тренировки: минуты, подходы, рекорд веса', async () => {
    await seedUser();
    const store = await getStore();
    const sets = (w: number) => [{ exerciseId: 'ex-squat', weight: w, reps: 8, doneAt: new Date().toISOString() }];
    await store.put('workouts', { id: 'old', date: addDays(today(), -7), title: 'Ноги', startedAt: addDays(today(), -7) + 'T10:00:00.000Z', finishedAt: addDays(today(), -7) + 'T11:00:00.000Z', sets: sets(50) });
    const start = new Date(Date.now() - 68 * 60_000).toISOString();
    await store.put('workouts', { id: 'new', date: today(), title: 'Ноги и ягодицы', startedAt: start, finishedAt: new Date().toISOString(), sets: [...sets(52.5), ...sets(55)] });
    __state.params = { id: 'new' };
    await render(<WorkoutDone />);
    expect(await screen.findByText('Тренировка завершена')).toBeTruthy();
    expect(screen.getByText('68')).toBeTruthy();
    expect(screen.getByText('минут')).toBeTruthy();
    expect(screen.getByText('подхода')).toBeTruthy();
    expect(screen.getByText('рекорд')).toBeTruthy();
    expect(screen.getByText('Присед со штангой: 55 кг × 8')).toBeTruthy();
    expect(screen.getByText('рекорд веса, на 5 кг больше')).toBeTruthy();
    await fireEvent.press(screen.getByText('Тяжело'));
    await fireEvent.press(screen.getByText('Готово'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect((await store.get('workouts', 'new')) as { feeling?: string }).toMatchObject({ feeling: 'hard' });
  });
});

describe('«Прогресс» 5.1', () => {
  it('три вкладки: неделя, замеры, достижения', async () => {
    await seedUser();
    await render(<Progress />);
    expect(await screen.findByText('Прогресс')).toBeTruthy();
    expect(screen.getByText('Тренировки')).toBeTruthy();
    expect(screen.getByText('Рабочие веса')).toBeTruthy();
    await fireEvent.press(screen.getByText('Замеры'));
    expect(await screen.findByText(/61,4 кг/)).toBeTruthy();
    expect(screen.getByText('Добавить замер за эту неделю')).toBeTruthy();
    await fireEvent.press(screen.getByText('Достижения'));
    expect(await screen.findByText('Месяц без пропусков')).toBeTruthy();
    expect(screen.getByText('Директор зала')).toBeTruthy();
    expect(screen.getByText('Рекордсменка')).toBeTruthy();
    expect(screen.getByText('Архитектор тела')).toBeTruthy();
  });
});

describe('профиль 5.3', () => {
  it('норма меняется вместе с целью', async () => {
    await seedUser();
    await render(<Settings />);
    expect(await screen.findByText('Анна')).toBeTruthy();
    expect(screen.getByText(/^1\s750 ккал$/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Белки, жиры и клетчатка'));
    expect(screen.getByText('125 г')).toBeTruthy();
    await fireEvent.press(screen.getByText('Набор'));
    await waitFor(() => expect(screen.getByText(/^2\s260 ккал$/)).toBeTruthy());
    expect(screen.getByText('320 г')).toBeTruthy();
    await fireEvent.press(screen.getByText('Рекомпозиция'));
    await waitFor(() => expect(screen.getByText(/^1\s950 ккал$/)).toBeTruthy());
    expect((await getProfile())?.goal).toBe('recomp');
  });

  it('названия целей не переносятся и не режутся: каждая в одну строку', async () => {
    await seedUser();
    await render(<Settings />);
    await screen.findByText('Анна');
    for (const g of ['Снижение', 'Поддержание', 'Рекомпозиция', 'Набор']) expect(screen.getByText(g).props.numberOfLines).toBe(1);
  });

  it('дефицит на снижении веса пересчитывает норму', async () => {
    await seedUser();
    await render(<Settings />);
    await fireEvent.press(await screen.findByText('−20%'));
    await waitFor(() => expect(screen.getByText(/^1\s650 ккал$/)).toBeTruthy());
    expect((await getProfile())?.deficit).toBe(20);
  });

  it('образ жизни меняется в профиле и пересчитывает норму', async () => {
    await seedUser();
    await render(<Settings />);
    await fireEvent.press(await screen.findByText('Активность'));
    await fireEvent.press(await screen.findByText('Не тренируюсь'));
    await waitFor(async () => expect((await getProfile())?.lifestyle.workouts).toBe('0'));
    expect((await getProfile())!.norm!.kcal).toBeLessThan(1750);
  });

  it('ручная норма сохраняется и помечается', async () => {
    await seedUser();
    __state.params = { manual: '1' };
    await render(<Settings />);
    expect(await screen.findByText('Норма вручную')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Калории'), '1900');
    await fireEvent.press(screen.getByText('Сохранить норму'));
    await waitFor(async () => expect((await getProfile())?.normOverride?.kcal).toBe(1900));
  });

  it('ИИ в приложении нет', async () => {
    await seedUser();
    await render(<Settings />);
    await screen.findByText('Анна');
    expect(screen.queryByText('ИИ-помощник')).toBeNull();
  });

  it('из профиля можно открыть обновление с GitHub', async () => {
    await seedUser();
    await render(<Settings />);
    await fireEvent.press(await screen.findByText('Обновление'));
    expect(router.push).toHaveBeenCalledWith('/settings/update');
  });

  it('из профиля открываются руководство и список изменений', async () => {
    await seedUser();
    await render(<Settings />);
    await fireEvent.press(await screen.findByText('Как пользоваться'));
    expect(router.push).toHaveBeenCalledWith('/settings/guide');
    await fireEvent.press(screen.getByText('Что нового'));
    expect(router.push).toHaveBeenCalledWith('/settings/changelog');
  });

  it('список изменений показывает текущую версию и прячет более новую', async () => {
    await render(<ChangelogScreen />);
    expect(await screen.findAllByText('Что нового')).toHaveLength(1);
    expect(screen.getByText('2.0.0')).toBeTruthy();
    expect(screen.queryByText('2.1.0')).toBeNull();
    expect(screen.getByText(/уже сохранённый продукт FatSecret/)).toBeTruthy();
  });

  it('руководство не повторяет заголовок экрана', async () => {
    await render(<GuideScreen />);
    expect(await screen.findAllByText('Как пользоваться')).toHaveLength(1);
    expect(screen.queryByText('Как пользоваться Gainly')).toBeNull();
    expect(screen.getByText('Питание')).toBeTruthy();
  });

  it('окно после обновления показывает «Что нового» один раз', async () => {
    await seedUser();
    await setMeta(META.lastSeenVersion, '1.3.0');
    await render(<LaunchNotes />);
    expect(await screen.findAllByText('Что нового')).toHaveLength(1);
    expect(screen.getByText('2.0.0')).toBeTruthy();
  });
});
