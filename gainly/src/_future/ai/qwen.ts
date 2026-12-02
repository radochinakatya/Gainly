export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type AiErrorCode = 'config' | 'auth' | 'rate' | 'timeout' | 'network' | 'server' | 'bad_response';

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export type ChatConfig = { baseUrl: string; apiKey: string; model: string };

/** Понятные причины вместо «что-то пошло не так» (раздел «Ошибки» в ТЗ). */
export const AI_ERROR_TEXT: Record<AiErrorCode, string> = {
  config: 'Проверь адрес API и ключ в настройках ИИ',
  auth: 'Ключ не подходит к этому региону. Проверь регион и ключ',
  rate: 'Превышен лимит запросов. Подожди минуту и повтори',
  timeout: 'Qwen не ответил за 45 секунд. Попробуй ещё раз',
  network: 'Нет связи с Qwen. Проверь интернет',
  server: 'Сервис Qwen сейчас недоступен. Попробуй позже',
  bad_response: 'Qwen вернул ответ, который не получилось разобрать',
};

export const TIMEOUT_MS = 45_000;

type Options = {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
};

function validate(cfg: ChatConfig) {
  if (!cfg.apiKey.trim() || !/^https?:\/\//.test(cfg.baseUrl) || cfg.baseUrl.includes('<workspace>')) {
    throw new AiError('config', cfg.baseUrl.includes('<workspace>') ? 'Замени <workspace> в адресе на ID своего рабочего пространства' : AI_ERROR_TEXT.config);
  }
}

/**
 * POST {baseUrl}/chat/completions (OpenAI-совместимый режим Alibaba Cloud Model Studio).
 * Ключ уходит только на указанный адрес. Таймаут 45 с через AbortController.
 */
export async function chat(cfg: ChatConfig, messages: ChatMessage[], opts: Options = {}): Promise<{ text: string; ms: number }> {
  validate(cfg);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? TIMEOUT_MS);
  opts.signal?.addEventListener('abort', () => controller.abort());
  const started = Date.now();
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey.trim()}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature: opts.temperature ?? 0.4,
        ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        messages,
      }),
    });
    if (res.status === 401 || res.status === 403) throw new AiError('auth', AI_ERROR_TEXT.auth);
    if (res.status === 429) throw new AiError('rate', AI_ERROR_TEXT.rate);
    if (res.status >= 500) throw new AiError('server', AI_ERROR_TEXT.server);
    if (!res.ok) throw new AiError('bad_response', `${AI_ERROR_TEXT.bad_response} (${res.status})`);
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new AiError('bad_response', AI_ERROR_TEXT.bad_response);
    return { text, ms: Date.now() - started };
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (timedOut) throw new AiError('timeout', AI_ERROR_TEXT.timeout);
    if (opts.signal?.aborted) throw new AiError('network', 'Запрос отменён');
    throw new AiError('network', AI_ERROR_TEXT.network);
  } finally {
    clearTimeout(timer);
  }
}

/** Проверка подключения: короткий запрос с max_tokens: 5. */
export async function testConnection(cfg: ChatConfig, fetchImpl?: typeof fetch): Promise<{ ms: number }> {
  const { ms } = await chat(cfg, [{ role: 'user', content: 'ping' }], { maxTokens: 5, timeoutMs: 15_000, fetchImpl });
  return { ms };
}

/** Достаёт JSON из ответа, даже если модель обернула его в ```json … ``` или добавила текст. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(raw);
  } catch {
    const a = raw.indexOf('{');
    const b = raw.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(raw.slice(a, b + 1));
    throw new AiError('bad_response', AI_ERROR_TEXT.bad_response);
  }
}
