import { AiError, chat, extractJson, testConnection } from './qwen';
import { BASE_EXERCISES } from '../../shared/db/seed/exercises';
import { aiPlanToTraining, buildLocalPlan, buildMessages, parseAiPlan, requestPlan, type AiPlanInput } from './plan';

const cfg = { baseUrl: 'https://ws.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1', apiKey: 'sk-test', model: 'qwen-plus' };
const input: AiPlanInput = { goal: 'cut', experience: '1y', daysPerWeek: 3, minutes: 60, place: 'gym', focus: ['glutes', 'back'], limits: 'колено' };

const item = (exercise: string, isNew = false) => ({ exercise, isNew, sets: 3, repsMin: 8, repsMax: 10, startWeight: null });
const goodPlan = {
  title: 'Низ, верх и всё тело',
  weeks: 8,
  deloadWeeks: [4, 8],
  rationale: 'Ноги дважды',
  days: [
    { title: 'Ноги', weekday: 3, items: [item('Присед со штангой'), item('Румынская тяга'), item('Ягодичный мост'), item('Отведение ноги на блоке', true)] },
    { title: 'Верх', weekday: 2, items: [item('Тяга верхнего блока'), item('Жим гантелей лёжа'), item('Махи в стороны')] },
  ],
};

const reply = (status: number, body: unknown): typeof fetch => (async () => ({ ok: status < 400, status, json: async () => body })) as never;
const ok = (content: string) => reply(200, { choices: [{ message: { content } }] });

describe('qwen: ошибки по ТЗ', () => {
  it('401/403 — ключ не подходит, 429 — лимит, 5xx — сервис', async () => {
    await expect(chat(cfg, [], { fetchImpl: reply(401, {}) })).rejects.toMatchObject({ code: 'auth' });
    await expect(chat(cfg, [], { fetchImpl: reply(403, {}) })).rejects.toMatchObject({ code: 'auth' });
    await expect(chat(cfg, [], { fetchImpl: reply(429, {}) })).rejects.toMatchObject({ code: 'rate' });
    await expect(chat(cfg, [], { fetchImpl: reply(503, {}) })).rejects.toMatchObject({ code: 'server' });
  });
  it('нет сети', async () => {
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as never;
    await expect(chat(cfg, [], { fetchImpl: down })).rejects.toMatchObject({ code: 'network' });
  });
  it('таймаут обрывает запрос', async () => {
    const hang = ((_: string, init: RequestInit) => new Promise((_res, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as never;
    await expect(chat(cfg, [], { fetchImpl: hang, timeoutMs: 20 })).rejects.toMatchObject({ code: 'timeout' });
  });
  it('адрес с <workspace> и пустой ключ не отправляются', async () => {
    await expect(chat({ ...cfg, baseUrl: 'https://<workspace>.x/v1' }, [])).rejects.toMatchObject({ code: 'config' });
    await expect(chat({ ...cfg, apiKey: ' ' }, [])).rejects.toMatchObject({ code: 'config' });
  });
  it('запрос уходит с Bearer, моделью и json-режимом', async () => {
    const spy = jest.fn(ok('{}')) as unknown as jest.MockedFunction<typeof fetch>;
    await chat(cfg, [{ role: 'user', content: 'x' }], { json: true, fetchImpl: spy });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${cfg.baseUrl}/chat/completions`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'qwen-plus', temperature: 0.4, response_format: { type: 'json_object' } });
  });
  it('проверка подключения шлёт max_tokens: 5', async () => {
    const spy = jest.fn(ok('pong')) as unknown as jest.MockedFunction<typeof fetch>;
    await testConnection(cfg, spy);
    expect(JSON.parse((spy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).max_tokens).toBe(5);
  });
});

describe('план от ИИ', () => {
  it('extractJson понимает обёртку ```json', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Вот план: {"a":1} готово')).toEqual({ a: 1 });
    expect(() => extractJson('нет json')).toThrow(AiError);
  });
  it('Zod-схема: хороший план проходит, с одним днём — нет', () => {
    expect(parseAiPlan(JSON.stringify(goodPlan)).days).toHaveLength(2);
    expect(() => parseAiPlan(JSON.stringify({ ...goodPlan, days: [goodPlan.days[0]] }))).toThrow(/схеме/);
  });
  it('запрос содержит только то, что можно отправлять', () => {
    const msgs = buildMessages(input, [{ exercise: 'Присед со штангой', weight: 50, reps: [8, 8, 8] }], BASE_EXERCISES);
    const user = JSON.parse(msgs[1].content);
    expect(Object.keys(user).sort()).toEqual(['daysPerWeek', 'exercises', 'experience', 'focus', 'goal', 'history', 'limits', 'minutes', 'place', 'schema']);
  });
  it('requestPlan: при невалидном ответе просит исправить один раз', async () => {
    const calls: string[] = [];
    const fetchImpl = (async () => {
      calls.push('x');
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: calls.length === 1 ? '{"oops":1}' : JSON.stringify(goodPlan) } }] }) };
    }) as never;
    const plan = await requestPlan(cfg, input, [], BASE_EXERCISES, { fetchImpl });
    expect(calls).toHaveLength(2);
    expect(plan.title).toBe('Низ, верх и всё тело');
  });
  it('requestPlan: два плохих ответа подряд — ошибка', async () => {
    await expect(requestPlan(cfg, input, [], BASE_EXERCISES, { fetchImpl: ok('{"oops":1}') })).rejects.toMatchObject({ code: 'bad_response' });
  });
  it('aiPlanToTraining: знакомые упражнения из библиотеки, новые создаются', () => {
    const { plan, created } = aiPlanToTraining(parseAiPlan(JSON.stringify(goodPlan)), BASE_EXERCISES, { goal: 'cut', model: 'qwen-plus' });
    expect(created.map((e) => e.name)).toEqual(['Отведение ноги на блоке']);
    expect(created[0]).toMatchObject({ custom: true, equipment: 'cable' });
    expect(plan.days[0].items[0].exerciseId).toBe('ex-squat');
    expect(plan.days[0].weekdays).toEqual([3]);
    expect(plan.source).toBe('ai');
    expect(plan.active).toBe(false);
  });
});

describe('план без ИИ', () => {
  it.each([2, 3, 4, 5])('%i дн: дни, упражнения и дни недели', (days) => {
    const plan = buildLocalPlan({ ...input, daysPerWeek: days }, BASE_EXERCISES);
    expect(plan.days).toHaveLength(days);
    for (const d of plan.days) expect(d.items.length).toBeGreaterThanOrEqual(3);
    expect(new Set(plan.days.map((d) => d.weekdays[0])).size).toBe(days);
  });
  it('дома — только гантели и свой вес', () => {
    const plan = buildLocalPlan({ ...input, place: 'home' }, BASE_EXERCISES);
    const ids = new Set(plan.days.flatMap((d) => d.items.map((i) => i.exerciseId)));
    for (const id of ids) expect(['dumbbell', 'bodyweight']).toContain(BASE_EXERCISES.find((e) => e.id === id)?.equipment);
  });
});
