import type { StepsNative } from '../../../modules/gainly-steps';
import { MemoryStore } from '../../shared/db/memoryStore';
import { setStore } from '../../shared/db/store';
import { addDays, today } from '../../shared/lib/dates';
import { getValue } from '../habits/repo';
import { STEPS_ID } from '../habits/lib/habits';
import { applySensorSample, connectSamsung, connectSensor, disconnectSteps, getStepsSource, samsungStatus, sensorStatus, setStepsNative, syncSteps } from './steps';

function fake(over: Partial<StepsNative> = {}): StepsNative {
  return {
    samsungStatus: async () => 'ready',
    samsungRequestPermission: async () => true,
    samsungSteps: async () => 6412,
    sensorAvailable: async () => true,
    sensorPermissionGranted: async () => true,
    readStepCounter: async () => ({ value: 1000, boot: 5 }),
    ...over,
  };
}

beforeEach(() => {
  setStore(new MemoryStore());
  setStepsNative(undefined, async () => true);
});
afterAll(() => setStepsNative(undefined));

describe('Samsung Health (Samsung Health Data SDK)', () => {
  it('без собственной сборки (Expo Go) — понятный статус и отказ', async () => {
    setStepsNative(null);
    expect(await samsungStatus()).toBe('no-module');
    const r = await connectSamsung();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/собственная сборка/);
  });

  it.each([
    ['no-sdk', /samsung-health-data-api\.aar/],
    ['not-installed', /не установлен/],
    ['old-version', /6\.30\.2/],
    ['disabled', /отключён/],
  ] as const)('статус «%s» объясняет, что делать', async (status, re) => {
    setStepsNative(fake({ samsungStatus: async () => status }));
    const r = await connectSamsung();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(re);
    expect(await getStepsSource()).toBe('manual');
  });

  it('запрос разрешения: после «Разрешить» источник включается и шаги подтягиваются за 7 дней', async () => {
    const native = fake();
    const req = jest.spyOn(native, 'samsungRequestPermission');
    const steps = jest.spyOn(native, 'samsungSteps');
    setStepsNative(native);
    const r = await connectSamsung();
    expect(r.ok).toBe(true);
    expect(req).toHaveBeenCalledTimes(1);
    expect(await getStepsSource()).toBe('samsung');
    expect(steps).toHaveBeenCalledTimes(7);
    expect(await getValue(STEPS_ID, today())).toBe(6412);
    expect(await getValue(STEPS_ID, addDays(today(), -6))).toBe(6412);
  });

  it('границы дня — локальная полночь, сутки целиком', async () => {
    const native = fake();
    const steps = jest.spyOn(native, 'samsungSteps');
    setStepsNative(native);
    await connectSamsung();
    const [start, end] = steps.mock.calls[0];
    expect([new Date(start).getHours(), new Date(start).getMinutes()]).toEqual([0, 0]);
    expect(end - start).toBeGreaterThanOrEqual(23 * 3600_000);
  });

  it('отказ в разрешении: источник не включается, подсказка про режим разработчика', async () => {
    setStepsNative(fake({ samsungRequestPermission: async () => false }));
    const r = await connectSamsung();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Режим разработчика/);
    expect(await getStepsSource()).toBe('manual');
    expect(await syncSteps()).toBe(false);
  });

  it('сбой чтения не роняет приложение, значения остаются прежними', async () => {
    const native = fake();
    setStepsNative(native);
    await connectSamsung();
    native.samsungSteps = async () => {
      throw new Error('нет доступа');
    };
    await expect(syncSteps()).resolves.toBe(false);
    expect(await getValue(STEPS_ID, today())).toBe(6412);
  });
});

describe('шагомер телефона', () => {
  it('статусы: нет датчика, нужно разрешение, готов', async () => {
    setStepsNative(fake({ sensorAvailable: async () => false }));
    expect(await sensorStatus()).toBe('no-sensor');
    setStepsNative(fake({ sensorPermissionGranted: async () => false }));
    expect(await sensorStatus()).toBe('need-permission');
    setStepsNative(fake());
    expect(await sensorStatus()).toBe('ready');
    setStepsNative(null);
    expect(await sensorStatus()).toBe('no-module');
  });

  it('просит у Android разрешение и включает источник; отказ ничего не включает', async () => {
    let granted = false;
    const native = fake({ sensorPermissionGranted: async () => granted });
    const ask = jest.fn(async () => {
      granted = true;
      return true;
    });
    setStepsNative(native, ask);
    expect((await connectSensor()).ok).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await getStepsSource()).toBe('sensor');

    await disconnectSteps();
    granted = false;
    setStepsNative(native, async () => false);
    const r = await connectSensor();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Физическая активность/);
    expect(await getStepsSource()).toBe('manual');
  });

  it('первый отсчёт даёт 0, следующие накапливают разницу счётчика', async () => {
    let value = 10_000;
    setStepsNative(fake({ readStepCounter: async () => ({ value, boot: 5 }) }));
    await connectSensor(); // первый отсчёт
    expect(await getValue(STEPS_ID, today())).toBe(0);
    value = 10_800;
    await syncSteps();
    expect(await getValue(STEPS_ID, today())).toBe(800);
    value = 11_300;
    await syncSteps();
    expect(await getValue(STEPS_ID, today())).toBe(1300);
  });
});

describe('учёт счётчика шагов по дням', () => {
  const d1 = '2026-11-14';
  const d2 = '2026-11-15';
  const d4 = '2026-11-17';

  it('без прошлого отсчёта начинаем с нуля', () => {
    expect(applySensorSample(null, { value: 5000, boot: 1 }, d1)).toEqual({ state: { day: d1, today: 0, last: 5000, boot: 1 }, writes: [{ day: d1, steps: 0 }] });
  });
  it('в пределах дня прибавляется разница', () => {
    const { state, writes } = applySensorSample({ day: d1, today: 1000, last: 5000, boot: 1 }, { value: 5600, boot: 1 }, d1);
    expect(writes).toEqual([{ day: d1, steps: 1600 }]);
    expect(state).toMatchObject({ today: 1600, last: 5600 });
  });
  it('перезагрузка телефона обнуляет счётчик: весь новый отсчёт — новые шаги', () => {
    expect(applySensorSample({ day: d1, today: 1000, last: 9000, boot: 1 }, { value: 300, boot: 2 }, d1).writes).toEqual([{ day: d1, steps: 1300 }]);
    // и без номера загрузки: значение стало меньше прошлого
    expect(applySensorSample({ day: d1, today: 0, last: 9000, boot: -1 }, { value: 200, boot: -1 }, d1).writes).toEqual([{ day: d1, steps: 200 }]);
  });
  it('новый день: прирост делится между вчера и сегодня, вчерашнее итоговое значение сохраняется', () => {
    const { state, writes } = applySensorSample({ day: d1, today: 4000, last: 9000, boot: 1 }, { value: 9800, boot: 1 }, d2);
    expect(writes).toEqual([{ day: d1, steps: 4400 }, { day: d2, steps: 400 }]);
    expect(state).toEqual({ day: d2, today: 400, last: 9800, boot: 1 });
  });
  it('если приложение не открывали несколько дней, прирост делится поровну между днями', () => {
    const { writes } = applySensorSample({ day: d1, today: 0, last: 1000, boot: 1 }, { value: 13_000, boot: 1 }, d4);
    expect(writes.map((w) => w.day)).toEqual([d1, '2026-11-15', '2026-11-16', d4]);
    expect(writes.reduce((t, w) => t + w.steps, 0)).toBe(12_000);
    for (const w of writes) expect(w.steps).toBe(3000);
  });
  it('отрицательных шагов не бывает', () => {
    expect(applySensorSample({ day: d1, today: 10, last: 100, boot: 1 }, { value: 100, boot: 1 }, d1).writes[0].steps).toBe(10);
  });
});
