import { base64, FatSecretError, getToken, parseDescription, productFromFood, resetFatSecretToken, searchFatSecret, getFatSecretProduct, testFatSecret } from './fatsecret';

const keys = { clientId: 'abc', clientSecret: 'xyz' };
const free = { premierRu: false };
const premier = { premierRu: true };

const reply = (status: number, body: unknown) => (async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch;
/** Первый ответ — токен, дальше — то, что передали. */
const routes = (api: unknown, apiStatus = 200) =>
  jest.fn(async (url: string) => (String(url).includes('oauth') ? { ok: true, status: 200, json: async () => ({ access_token: 'T', expires_in: 86400 }) } : { ok: apiStatus < 400, status: apiStatus, json: async () => api })) as unknown as jest.MockedFunction<typeof fetch>;

beforeEach(() => resetFatSecretToken());

describe('FatSecret: авторизация', () => {
  it('base64 совпадает со стандартным', () => {
    const known: Record<string, string> = { 'abc:xyz': 'YWJjOnh5eg==', a: 'YQ==', ab: 'YWI=', 'abcd:1234567890': 'YWJjZDoxMjM0NTY3ODkw', 'Client:Secret': 'Q2xpZW50OlNlY3JldA==' };
    for (const [s, b] of Object.entries(known)) expect(base64(s)).toBe(b);
  });
  it('токен запрашивается с Basic и client_credentials, потом берётся из памяти', async () => {
    const f = routes({ foods: {} });
    expect(await getToken(keys, { fetchImpl: f })).toBe('T');
    await getToken(keys, { fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://oauth.fatsecret.com/connect/token');
    expect((init.headers as Record<string, string>).Authorization).toBe('Basic YWJjOnh5eg==');
    expect(init.body).toBe('grant_type=client_credentials');
  });
  it('токен обновляется за минуту до конца срока', async () => {
    const f = routes({});
    let t = 0;
    await getToken(keys, { fetchImpl: f, now: () => t });
    t = 86_400_000 - 30_000;
    await getToken(keys, { fetchImpl: f, now: () => t });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('без ключей, с неверными ключами и без сети — понятные ошибки', async () => {
    await expect(getToken({ clientId: '', clientSecret: '' })).rejects.toMatchObject({ code: 'config' });
    await expect(getToken(keys, { fetchImpl: reply(401, {}) })).rejects.toMatchObject({ code: 'auth' });
    await expect(getToken(keys, { fetchImpl: reply(400, {}) })).rejects.toMatchObject({ code: 'auth' });
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(getToken(keys, { fetchImpl: down })).rejects.toMatchObject({ code: 'network' });
  });
});

describe('FatSecret: поиск', () => {
  const foods = { foods: { food: [
    { food_id: '1', food_name: 'Творог', brand_name: 'Молочный', food_description: 'Per 100g - Calories: 121kcal | Fat: 5.00g | Carbs: 3.00g | Protein: 17.00g' },
    { food_id: '2', food_name: 'Яблоко', food_type: 'Generic', food_description: 'Per 1 medium - Calories: 95kcal | Fat: 0.31g | Carbs: 25.13g | Protein: 0.47g' },
  ] } };

  it('разбирает список, описание «на 100 г» превращается в КБЖУ', async () => {
    const f = routes(foods);
    const hits = await searchFatSecret('творог', keys, free, { fetchImpl: f });
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ id: '1', name: 'Творог', brand: 'Молочный', kcalPer100: 121, per100: { kcal: 121, protein: 17, fat: 5, carbs: 3 } });
    expect(hits[1].per100).toBeUndefined(); // «на порцию»: граммы узнаем при выборе
    const [, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    const body = new URLSearchParams(init.body as string);
    expect(body.get('method')).toBe('foods.search');
    expect(body.get('search_expression')).toBe('творог');
    expect(body.get('format')).toBe('json');
    expect(body.get('region')).toBeNull();
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer T');
  });
  it('на тарифе Premier уходят регион RU и язык ru', async () => {
    const f = routes({ foods: {} });
    await searchFatSecret('яблоко', keys, premier, { fetchImpl: f });
    const body = new URLSearchParams((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect([body.get('region'), body.get('language')]).toEqual(['RU', 'ru']);
  });
  it('один результат приходит объектом, а не массивом; пустой — без поля food', async () => {
    expect(await searchFatSecret('x', keys, free, { fetchImpl: routes({ foods: { food: foods.foods.food[0] } }) })).toHaveLength(1);
    expect(await searchFatSecret('x', keys, free, { fetchImpl: routes({ foods: {} }) })).toEqual([]);
  });
  it('ошибки API: нет прав на регион, лимит, сервер', async () => {
    await expect(searchFatSecret('x', keys, premier, { fetchImpl: routes({ error: { code: 14, message: 'Missing scope' } }) })).rejects.toThrow(/Premier/);
    await expect(searchFatSecret('x', keys, free, { fetchImpl: routes({}, 429) })).rejects.toMatchObject({ code: 'rate' });
    await expect(searchFatSecret('x', keys, free, { fetchImpl: routes({}, 500) })).rejects.toBeInstanceOf(FatSecretError);
  });
  it('проверка подключения возвращает число найденного', async () => {
    expect(await testFatSecret(keys, free, { fetchImpl: routes(foods) })).toEqual({ count: 2 });
  });
});

describe('FatSecret: карточка продукта', () => {
  it('порция в граммах приводится к 100 г', () => {
    const p = productFromFood({ food_id: '5', food_name: 'Сыр', servings: { serving: [{ serving_description: '1 ломтик', metric_serving_amount: '30.000', metric_serving_unit: 'g', calories: '108', protein: '7.5', fat: '9', carbohydrate: '0.3', fiber: '0' }] } });
    expect(p).toMatchObject({ id: 'fs-5', name: 'Сыр', unit: 'g', source: 'fatsecret', per100: { kcal: 360, protein: 25, fat: 30, carbs: 1 } });
  });
  it('предпочитает порцию 100 г, понимает миллилитры', () => {
    const p = productFromFood({
      food_id: '6',
      food_name: 'Молоко',
      servings: { serving: [{ metric_serving_amount: '244', metric_serving_unit: 'ml', calories: '122', protein: '8', fat: '4.8', carbohydrate: '12', fiber: '0' }, { metric_serving_amount: '100', metric_serving_unit: 'ml', calories: '50', protein: '3.3', fat: '2', carbohydrate: '4.9', fiber: '0' }] },
    });
    expect(p).toMatchObject({ unit: 'ml', per100: { kcal: 50, protein: 3.3 } });
  });
  it('без метрических порций или без калорий продукт не создаётся', () => {
    expect(productFromFood({ food_id: '7', food_name: 'X', servings: { serving: { serving_description: '1 шт', calories: '10' } } })).toBeNull();
    expect(productFromFood({ food_id: '8', food_name: 'Y', servings: { serving: { metric_serving_amount: '100', metric_serving_unit: 'g', calories: '0' } } })).toBeNull();
    expect(productFromFood({})).toBeNull();
  });
  it('food.get.v4 запрашивается по id', async () => {
    const f = routes({ food: { food_id: '9', food_name: 'Гречка', servings: { serving: { metric_serving_amount: '100', metric_serving_unit: 'g', calories: '110', protein: '4', fat: '1', carbohydrate: '21', fiber: '3' } } } });
    const p = await getFatSecretProduct('9', keys, free, { fetchImpl: f });
    expect(p?.per100.kcal).toBe(110);
    const body = new URLSearchParams((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect([body.get('method'), body.get('food_id')]).toEqual(['food.get.v4', '9']);
  });
});

describe('описание из поиска', () => {
  it('понимает «на 100», игнорирует «на порцию»', () => {
    expect(parseDescription('Per 100g - Calories: 52kcal | Fat: 0.17g | Carbs: 13.81g | Protein: 0.26g').per100).toMatchObject({ kcal: 52, fat: 0.17, carbs: 13.81, protein: 0.26 });
    expect(parseDescription('Per 100ml - Calories: 42kcal | Fat: 1g | Carbs: 5g | Protein: 3g').unit).toBe('ml');
    expect(parseDescription('Per 1 serving - Calories: 300kcal').per100).toBeUndefined();
  });
});
