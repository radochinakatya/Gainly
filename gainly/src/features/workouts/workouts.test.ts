import { MemoryStore } from '../../shared/db/memoryStore';
import { BASE_EXERCISES } from '../../shared/db/seed/exercises';
import { getStore, setStore } from '../../shared/db/store';
import type { PlanDay, TrainingPlan, Workout } from '../../shared/db/types';
import { addDays, today, weekdayIndex } from '../../shared/lib/dates';
import { buildExerciseData, buildWeights, loadWorkouts } from './data';
import { activatePlan, emptyPlan, finishedWorkouts, getActivePlan, movePlanDate, nextDay, savePlan, saveWorkout, shiftWeekFrom, skipPlanDate, dayForDate } from './repo';
import { buildSets, lastLine, useSession } from './session';
import { hardStreak, nextTarget } from './lib/training';

const ex = (id: string) => BASE_EXERCISES.find((e) => e.id === `ex-${id}`)!;
const set = (id: string, weight: number, reps: number) => ({ exerciseId: `ex-${id}`, weight, reps, doneAt: '2026-10-29T12:00:00Z' });
const w = (date: string, sets: ReturnType<typeof set>[], extra: Partial<Workout> = {}): Workout => ({ id: `w-${date}`, date, title: 'Ноги', startedAt: `${date}T10:00:00Z`, finishedAt: `${date}T11:00:00Z`, sets, ...extra });

const day = (id: string, weekdays: number[], items: PlanDay['items']): PlanDay => ({ id, title: id, weekdays, time: '18:30', items });
const plan = (days: PlanDay[], createdAt = new Date().toISOString()): TrainingPlan => ({ ...emptyPlan(), createdAt, days, source: 'ai', goal: 'cut', weeks: 8, deloadWeeks: [4, 8], active: true });

beforeEach(async () => {
  setStore(new MemoryStore());
  await (await getStore()).putMany('exercises', BASE_EXERCISES);
  useSession.setState({ session: null });
});

describe('подходы тренировки', () => {
  const work = (sets: ReturnType<typeof buildSets>) => sets.filter((s) => !s.warmup);
  it('без истории берём стартовый вес из плана', () => {
    const sets = work(buildSets({ item: { sets: 3, repsMin: 8, repsMax: 10, startWeight: 40 }, history: [], step: 2.5, deload: false }));
    expect(sets).toEqual([{ weight: 40, reps: 8, done: false }, { weight: 40, reps: 8, done: false }, { weight: 40, reps: 8, done: false }]);
  });
  it('закрыла верх диапазона — вес +шаг, повторы снова с нижней границы', () => {
    const history = [50, 50, 50].map((weight) => ({ weight, reps: 10 }));
    const sets = work(buildSets({ item: { sets: 3, repsMin: 8, repsMax: 10 }, history, step: 2.5, deload: false }));
    expect(sets.map((s) => [s.weight, s.reps])).toEqual([[52.5, 8], [52.5, 8], [52.5, 8]]);
  });
  it('не закрыла — вес тот же, повторы как в прошлый раз', () => {
    const history = [{ weight: 50, reps: 9 }, { weight: 50, reps: 8 }, { weight: 50, reps: 8 }];
    expect(work(buildSets({ item: { sets: 3, repsMin: 8, repsMax: 10 }, history, step: 2.5, deload: false })).map((s) => [s.weight, s.reps])).toEqual([[50, 9], [50, 8], [50, 8]]);
  });
  it('разгрузочная неделя: веса × 0,8 по шагу', () => {
    const history = [50, 50, 50].map((weight) => ({ weight, reps: 8 }));
    expect(work(buildSets({ item: { sets: 3, repsMin: 8, repsMax: 8 }, history, step: 2.5, deload: true }))[0].weight).toBe(42.5); // (50+2.5)*0.8 = 42
  });
  it('перед рабочими подходами есть разминка', () => {
    const sets = buildSets({ item: { sets: 3, repsMin: 8, repsMax: 10, startWeight: 40 }, history: [], step: 2.5, deload: false });
    expect(sets.some((s) => s.warmup)).toBe(true);
    expect(sets.filter((s) => s.warmup).every((s) => s.weight < 40)).toBe(true);
  });
  it('свой вес: без килограммов, прогрессия по повторам', () => {
    const history = [12, 12, 12].map((reps) => ({ weight: 0, reps }));
    expect(nextTarget({ last: history, targetSets: 3, repsMax: 12, step: 0, track: 'reps' })).toMatchObject({ weight: 0, reps: 13, bumped: true });
    expect(work(buildSets({ item: { sets: 3, repsMin: 8, repsMax: 12 }, history, step: 0, deload: false, track: 'reps' })).every((s) => s.weight === 0)).toBe(true);
  });
  it('«прошлый раз»', () => {
    expect(lastLine([{ weight: 40, reps: 10 }, { weight: 40, reps: 10 }, { weight: 40, reps: 9 }])).toBe('40 кг × 10, 10, 9');
    expect(lastLine([])).toBe('раньше не делала');
  });
});

describe('активная тренировка: ход сессии', () => {
  const d = day('d1', [weekdayIndex(today())], [
    { exerciseId: 'ex-squat', sets: 2, repsMin: 8, repsMax: 8, startWeight: 50 },
    { exerciseId: 'ex-rdl', sets: 1, repsMin: 10, repsMax: 10, startWeight: 40 },
  ]);

  it('подход → отдых → следующее упражнение → завершение сохраняет тренировку', async () => {
    const p = plan([d]);
    const s = useSession.getState();
    await s.start(d, p);
    expect(useSession.getState().session?.exercises).toHaveLength(2);
    useSession.getState().skipWarmup();

    await s.completeSet();
    let cur = useSession.getState().session!;
    expect(cur.exercises[0].sets[0].done).toBe(true);
    expect(cur.rest?.kind).toBe('set');
    expect(cur.rest!.baseSec).toBe(150); // squat — базовое, 2:30

    useSession.getState().adjustSet(1, { weight: 52.5, reps: 7 });
    await useSession.getState().completeSet();
    cur = useSession.getState().session!;
    expect(cur.done.map((x) => [x.weight, x.reps])).toEqual([[50, 8], [52.5, 7]]);

    await useSession.getState().nextExercise();
    expect(useSession.getState().session!.exIdx).toBe(1);
    expect(useSession.getState().session!.rest?.kind).toBe('ex');
    useSession.getState().skipWarmup();
    await useSession.getState().completeSet();

    const saved = await useSession.getState().finish();
    expect(saved?.sets).toHaveLength(3);
    expect(useSession.getState().session).toBeNull();
    expect((await finishedWorkouts()).map((x) => x.id)).toEqual([saved!.id]);
  });

  it('пустая тренировка не сохраняется', async () => {
    await useSession.getState().start(d, plan([d]));
    expect(await useSession.getState().finish()).toBeNull();
    expect(await finishedWorkouts()).toHaveLength(0);
  });

  it('таймер: ±15 секунд и «Запомнить» сохраняет своё время упражнения', async () => {
    await useSession.getState().start(d, plan([d]));
    useSession.getState().skipWarmup();
    await useSession.getState().completeSet();
    useSession.getState().adjustRest(15);
    expect(useSession.getState().session!.delta).toBe(15);
    await useSession.getState().rememberRest();
    const s = useSession.getState().session!;
    expect(s.exercises[0].restSec).toBe(165);
    expect(s.justSaved).toBe(true);
    const { getRestSettings } = jest.requireActual('../../shared/db/meta') as typeof import('../../shared/db/meta');
    expect((await getRestSettings()).custom['ex-squat']).toBe(165);
  });

  it('вторая тренировка берёт веса с прогрессией от первой', async () => {
    await saveWorkout(w(addDays(today(), -7), [set('squat', 50, 8), set('squat', 50, 8)]));
    await useSession.getState().start(d, plan([d]));
    expect(useSession.getState().session!.exercises[0].sets.filter((x) => !x.warmup).map((x) => x.weight)).toEqual([52.5, 52.5]);
    expect(useSession.getState().session!.exercises[0].last).toBe('50 кг × 8, 8');
  });

  it('можно отменить подход, пропустить упражнение и вернуться назад', async () => {
    await useSession.getState().start(d, plan([d]));
    useSession.getState().skipWarmup();
    await useSession.getState().completeSet();
    expect(useSession.getState().session!.done).toHaveLength(1);
    await useSession.getState().undoLastSet();
    expect(useSession.getState().session!.done).toHaveLength(0);
    expect(useSession.getState().session!.exercises[0].sets.find((s) => !s.warmup)?.done).toBe(false);
    await useSession.getState().skipExercise();
    expect(useSession.getState().session!.exIdx).toBe(1);
    useSession.getState().prevExercise();
    expect(useSession.getState().session!.exIdx).toBe(0);
  });

  it('две тяжёлые тренировки подряд держат прогрессию', async () => {
    await saveWorkout(w(addDays(today(), -7), [set('squat', 50, 8), set('squat', 50, 8)], { feeling: 'hard' }));
    await saveWorkout({ ...w(addDays(today(), -3), [set('squat', 50, 8), set('squat', 50, 8)], { feeling: 'hard' }), id: 'w-hard-2' });
    expect(hardStreak(await finishedWorkouts())).toBe(2);
    await useSession.getState().start(d, plan([d]));
    expect(useSession.getState().session!.holdBump).toBe(true);
    expect(useSession.getState().session!.exercises[0].sets.filter((x) => !x.warmup).map((x) => x.weight)).toEqual([50, 50]);
  });
});

describe('экран «Тренировки»', () => {
  it('без плана — пусто, но счётчик недели работает', async () => {
    const d = await loadWorkouts();
    expect(d.plan).toBeUndefined();
    expect(d.week).toHaveLength(7);
  });

  it('неделя плана, разгрузка и сегодняшний день', async () => {
    const created = addDays(today(), -21) + 'T09:00:00.000Z'; // 4-я неделя
    const d1 = day('d1', [weekdayIndex(today())], [{ exerciseId: 'ex-squat', sets: 3, repsMin: 8, repsMax: 8, startWeight: 52.5 }]);
    const d2 = day('d2', [(weekdayIndex(today()) + 2) % 7], []);
    await activatePlan(plan([d1, d2], created));
    const d = await loadWorkouts();
    expect(d.weekIndex).toBe(3);
    expect(d.deload).toBe(true);
    expect(d.nextDeload).toBe(8); // номера недель с единицы, как в ТЗ
    expect(d.today?.day.id).toBe('d1');
    expect(d.today?.firstLine).toBe('присед со штангой 52,5 кг');
    expect(d.plannedThisWeek).toBe(2);
    expect(d.next?.day.id).toBe('d2');
  });

  it('выполненная тренировка помечает день и считается в неделе', async () => {
    const d1 = day('d1', [weekdayIndex(today())], []);
    await activatePlan(plan([d1]));
    await saveWorkout(w(today(), [set('squat', 50, 8)], { planDayId: 'd1' }));
    const d = await loadWorkouts();
    expect(d.today?.done?.id).toBe(`w-${today()}`);
    expect(d.doneThisWeek).toBe(1);
  });

  it('пропущенный день можно сдвинуть или закрыть без тренировки', async () => {
    const mon = day('d1', [0], []);
    const wed = day('d2', [2], []);
    const p = plan([mon, wed], '2026-10-26T09:00:00.000Z');
    await activatePlan(p);
    const skipped = skipPlanDate(p, '2026-10-26');
    expect(dayForDate(skipped, '2026-10-26')).toBeUndefined();
    const moved = movePlanDate(p, '2026-10-26', '2026-10-27');
    expect(dayForDate(moved, '2026-10-27')?.id).toBe('d1');
    const shifted = shiftWeekFrom(p, '2026-10-26');
    expect(dayForDate(shifted, '2026-10-26')).toBeUndefined();
    expect(dayForDate(shifted, '2026-10-27')?.id).toBe('d1');
    await savePlan(shifted);
  });

  it('активным остаётся один план', async () => {
    await activatePlan(plan([]));
    const second = plan([]);
    await activatePlan(second);
    expect((await getActivePlan())?.id).toBe(second.id);
    expect(nextDay(plan([day('x', [0], [])]), '2026-10-29')?.date).toBe('2026-11-02');
  });
});

describe('рабочие веса и упражнение', () => {
  const ws = [
    w('2026-10-01', [set('squat', 45, 8), set('press-db', 10, 8)]),
    w('2026-10-08', [set('squat', 50, 8), set('press-db', 10, 8)]),
    w('2026-10-15', [set('squat', 52.5, 8), set('press-db', 10, 8)]),
    w('2026-10-22', [set('squat', 55, 6), set('press-db', 10, 8)]),
  ];
  const exercises = [ex('squat'), ex('press-db'), ex('rdl')];

  it('рост, рекорды и «стоят»', () => {
    const d = buildWeights(ws, exercises, '2026-10-29');
    expect(d.rows.map((r) => r.exercise.id)).toEqual(['ex-squat', 'ex-press-db']); // без истории не показываем
    expect(d.rows[0]).toMatchObject({ delta: 10, record: true, current: '55 кг × 6, рекорд' });
    expect(d.rows[1]).toMatchObject({ stalled: true, delta: 0 });
    expect(d.records).toBe(1);
    expect(d.stalled).toBe(1);
    expect(d.avgGrowth).toBe(11); // (+22%, 0%) / 2
  });

  it('страница упражнения: лучший вес, максимум на 1 раз, следующий шаг', () => {
    const p = plan([day('d', [0], [{ exerciseId: 'ex-squat', sets: 3, repsMin: 8, repsMax: 8 }])]);
    const d = buildExerciseData(ex('squat'), ws, p);
    expect(d.bestWeight).toBe(55);
    expect(Math.floor(d.best1rm)).toBe(66); // 55 × 6 = 66, 52,5 × 8 = 66,5: показываем в меньшую сторону
    expect(d.growth).toBe(10);
    expect(d.next).toMatch(/55 кг × 8 во всех 3 подходах, потом \+2,5 кг/);
  });
});
