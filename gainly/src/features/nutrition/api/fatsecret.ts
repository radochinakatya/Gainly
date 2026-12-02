import * as SecureStore from 'expo-secure-store';
import { getMeta, setMeta } from '../../../shared/db/meta';
import type { Nutrients, Product } from '../../../shared/db/types';

/**
 * Каталог продуктов FatSecret через официальный Platform API (OAuth 2.0, client_credentials).
 * Он встроен в поиск продуктов и работает без настроек в приложении: ключи задаются при сборке
 * (EXPO_PUBLIC_FATSECRET_CLIENT_ID и EXPO_PUBLIC_FATSECRET_CLIENT_SECRET в .env.local). Пока их нет, поиск идёт по встроенной базе и Open Food Facts.
 * Русские названия и регион RU доступны только на тарифе Premier: включается EXPO_PUBLIC_FATSECRET_PREMIER=1.
 */
const TOKEN_URL = 'https://oauth.fatsecret.com/connect/token';
const API_URL = 'https://platform.fatsecret.com/rest/server.api';
export const FATSECRET_ATTRIBUTION = 'Данные: FatSecret';
export const FATSECRET_SIGNUP_URL = 'https://platform.fatsecret.com/';

const ID_KEY = 'gainly.fatsecret.id';
const SECRET_KEY = 'gainly.fatsecret.secret';
const SETTINGS_KEY = 'fatsecret';

export type FatSecretSettings = { premierRu: boolean };
export type FatSecretKeys = { clientId: string; clientSecret: string };

export class FatSecretError extends Error {
  constructor(
    public readonly code: 'config' | 'auth' | 'network' | 'api' | 'rate',
    message: string,
  ) {
    super(message);
    this.name = 'FatSecretError';
  }
}

// ---------- хранение ключей и настроек ----------

export async function getKeys(): Promise<FatSecretKeys> {
  const envId = process.env.EXPO_PUBLIC_FATSECRET_CLIENT_ID ?? '';
  const envSecret = process.env.EXPO_PUBLIC_FATSECRET_CLIENT_SECRET ?? '';
  if (envId && envSecret) return { clientId: envId, clientSecret: envSecret };
  try {
    return { clientId: (await SecureStore.getItemAsync(ID_KEY)) ?? '', clientSecret: (await SecureStore.getItemAsync(SECRET_KEY)) ?? '' };
  } catch {
    return { clientId: '', clientSecret: '' };
  }
}

export async function saveKeys(k: FatSecretKeys) {
  try {
    for (const [key, v] of [[ID_KEY, k.clientId], [SECRET_KEY, k.clientSecret]] as const) {
      if (v.trim()) await SecureStore.setItemAsync(key, v.trim());
      else await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // защищённое хранилище недоступно: ключи не сохранятся
  }
  cached = null;
}

export const getFatSecretSettings = async (): Promise<FatSecretSettings> => ({ premierRu: process.env.EXPO_PUBLIC_FATSECRET_PREMIER === '1', ...(await getMeta<Partial<FatSecretSettings>>(SETTINGS_KEY, {})) });
export const saveFatSecretSettings = (s: FatSecretSettings) => setMeta(SETTINGS_KEY, s);

export const hasKeys = (k: FatSecretKeys) => !!k.clientId.trim() && !!k.clientSecret.trim();

// ---------- запросы ----------

type Fetch = typeof fetch;
type Opts = { fetchImpl?: Fetch; signal?: AbortSignal; now?: () => number };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Base64 для заголовка Basic без зависимости от btoa. Ключи только ASCII. */
export function base64(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i += 3) {
    const a = s.charCodeAt(i);
    const b = s.charCodeAt(i + 1);
    const c = s.charCodeAt(i + 2);
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (Number.isNaN(b) ? '=' : B64[(n >> 6) & 63]) + (Number.isNaN(c) ? '=' : B64[n & 63]);
  }
  return out;
}

let cached: { token: string; until: number; id: string } | null = null;

/** Токен живёт сутки: берём новый за минуту до конца. */
export async function getToken(keys: FatSecretKeys, o: Opts = {}): Promise<string> {
  if (!hasKeys(keys)) throw new FatSecretError('config', 'Введи Client ID и Client Secret от FatSecret');
  const now = (o.now ?? Date.now)();
  if (cached && cached.id === keys.clientId && cached.until - 60_000 > now) return cached.token;
  let res: Response;
  try {
    res = await (o.fetchImpl ?? fetch)(TOKEN_URL, {
      method: 'POST',
      signal: o.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${base64(`${keys.clientId.trim()}:${keys.clientSecret.trim()}`)}` },
      body: 'grant_type=client_credentials',
    });
  } catch {
    throw new FatSecretError('network', 'Нет связи с FatSecret. Проверь интернет');
  }
  if (res.status === 400 || res.status === 401) throw new FatSecretError('auth', 'FatSecret не принял ключи. Проверь Client ID и Client Secret');
  if (!res.ok) throw new FatSecretError('api', `FatSecret ответил ошибкой ${res.status}`);
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new FatSecretError('auth', 'FatSecret не выдал токен');
  cached = { token: body.access_token, until: now + (body.expires_in ?? 86_400) * 1000, id: keys.clientId };
  return body.access_token;
}

async function call(method: string, params: Record<string, string>, keys: FatSecretKeys, settings: FatSecretSettings, o: Opts): Promise<Record<string, unknown>> {
  const token = await getToken(keys, o);
  const form = new URLSearchParams({ method, format: 'json', ...params, ...(settings.premierRu ? { region: 'RU', language: 'ru' } : {}) });
  let res: Response;
  try {
    res = await (o.fetchImpl ?? fetch)(API_URL, { method: 'POST', signal: o.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${token}` }, body: form.toString() });
  } catch {
    throw new FatSecretError('network', 'Нет связи с FatSecret. Проверь интернет');
  }
  if (res.status === 401) {
    cached = null;
    throw new FatSecretError('auth', 'Доступ к FatSecret закрыт. Проверь ключи');
  }
  if (res.status === 429) throw new FatSecretError('rate', 'FatSecret: превышен лимит запросов на сегодня');
  if (!res.ok) throw new FatSecretError('api', `FatSecret ответил ошибкой ${res.status}`);
  const body = (await res.json()) as Record<string, unknown> & { error?: { code?: number; message?: string } };
  if (body.error) {
    const code = body.error.code;
    if (code === 13) cached = null; // токен недействителен: следующий запрос возьмёт новый, а не повторит с этим же
    // 13 — токен недействителен, 14 — нет прав (чаще всего регион и язык не входят в тариф)
    throw new FatSecretError(code === 13 ? 'auth' : 'api', code === 14 ? 'Регион и язык недоступны на твоём тарифе FatSecret. Выключи переключатель Premier' : (body.error.message ?? 'Ошибка FatSecret'));
  }
  return body;
}

const asArray = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};

export type FatSecretHit = { id: string; name: string; brand?: string; description: string; kcalPer100?: number; per100?: Nutrients };

/** «Per 100g - Calories: 52kcal | Fat: 0.17g | Carbs: 13.81g | Protein: 0.26g» → КБЖУ на 100 г/мл, если описание про 100. */
export function parseDescription(d: string): { per100?: Nutrients; unit?: 'g' | 'ml'; kcal?: number } {
  const per = d.match(/Per\s+(100)\s*(g|ml)\b/i) ?? d.match(/На\s+(100)\s*(г|мл)\b/i);
  const grab = (re: RegExp) => {
    const m = d.match(re);
    return m ? Number(m[1].replace(',', '.')) : undefined;
  };
  const kcal = grab(/(?:Calories|Калории)[:\s]+([\d.,]+)\s*(?:kcal|ккал)/i);
  const fat = grab(/(?:Fat|Жир[ы]?)[:\s]+([\d.,]+)\s*(?:g|г)/i);
  const carbs = grab(/(?:Carbs|Углеводы)[:\s]+([\d.,]+)\s*(?:g|г)/i);
  const protein = grab(/(?:Protein|Белк[и]?)[:\s]+([\d.,]+)\s*(?:g|г)/i);
  if (!per || kcal == null) return { kcal };
  return { kcal, unit: /ml|мл/i.test(per[2]) ? 'ml' : 'g', per100: { kcal, protein: protein ?? 0, fat: fat ?? 0, carbs: carbs ?? 0, fiber: 0 } };
}

export async function searchFatSecret(query: string, keys: FatSecretKeys, settings: FatSecretSettings, o: Opts = {}): Promise<FatSecretHit[]> {
  const body = await call('foods.search', { search_expression: query, max_results: '20' }, keys, settings, o);
  const foods = body.foods as { food?: unknown } | undefined;
  return asArray(foods?.food as Record<string, unknown> | Record<string, unknown>[] | undefined).map((f) => {
    const description = String(f.food_description ?? '');
    const parsed = parseDescription(description);
    return { id: String(f.food_id), name: String(f.food_name ?? ''), brand: f.brand_name ? String(f.brand_name) : undefined, description, kcalPer100: parsed.per100 ? parsed.kcal : undefined, per100: parsed.per100 };
  });
}

type Serving = { serving_description?: string; metric_serving_amount?: string | number; metric_serving_unit?: string; calories?: string | number; protein?: string | number; fat?: string | number; carbohydrate?: string | number; fiber?: string | number };

/** Из порций продукта выбирает метрическую (г или мл) и приводит КБЖУ к 100 г/мл. Предпочтение — порции «100 г». */
export function productFromFood(food: Record<string, unknown>): Product | null {
  const servings = asArray(((food.servings as { serving?: Serving | Serving[] } | undefined) ?? {}).serving);
  const metric = servings.filter((s) => num(s.metric_serving_amount) > 0 && /^(g|ml)$/i.test(String(s.metric_serving_unit ?? '')));
  const pick = metric.find((s) => num(s.metric_serving_amount) === 100) ?? metric[0];
  if (!pick) return null;
  const k = 100 / num(pick.metric_serving_amount);
  const r1 = (v: number) => Math.round(v * k * 10) / 10;
  const kcal = Math.round(num(pick.calories) * k);
  if (!kcal && !num(pick.protein) && !num(pick.carbohydrate) && !num(pick.fat)) return null;
  return {
    id: `fs-${String(food.food_id)}`,
    name: String(food.food_name ?? '').trim(),
    brand: food.brand_name ? String(food.brand_name) : undefined,
    unit: String(pick.metric_serving_unit).toLowerCase() === 'ml' ? 'ml' : 'g',
    source: 'fatsecret',
    per100: { kcal, protein: r1(num(pick.protein)), fat: r1(num(pick.fat)), carbs: r1(num(pick.carbohydrate)), fiber: r1(num(pick.fiber)) },
  };
}

export async function getFatSecretProduct(id: string, keys: FatSecretKeys, settings: FatSecretSettings, o: Opts = {}): Promise<Product | null> {
  const body = await call('food.get.v4', { food_id: id }, keys, settings, o);
  return productFromFood((body.food ?? {}) as Record<string, unknown>);
}

/** Проверка ключей: получаем токен и делаем пробный поиск. */
export async function testFatSecret(keys: FatSecretKeys, settings: FatSecretSettings, o: Opts = {}) {
  const hits = await searchFatSecret(settings.premierRu ? 'яблоко' : 'apple', keys, settings, o);
  return { count: hits.length };
}

export const resetFatSecretToken = () => {
  cached = null;
};
