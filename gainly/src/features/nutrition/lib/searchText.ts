/**
 * Поиск по-русски: «малиновое варенье» находит «Варенье из малины», «куриная грудка» — «Грудка курицы» и т. д.
 * Слова приводятся к основе (убираются окончания), сравниваются по началу, учитываются родственные слова
 * (курица ↔ куриный, картошка ↔ картофель) и одна опечатка в длинных словах. Порядок слов и предлоги не важны.
 */

const STOP = new Set(['из', 'с', 'со', 'и', 'в', 'на', 'без', 'по', 'для', 'от', 'до', 'к', 'у', 'о', 'the', 'of']);

/** Окончания, от длинных к коротким. */
const ENDINGS = [
  'ического', 'ическая', 'ические', 'ичного', 'ичная', 'ичные', 'ование', 'ования',
  'ового', 'овому', 'овыми', 'овая', 'овое', 'овые', 'овый', 'овой', 'овом', 'ными', 'ного', 'ному', 'ная', 'ное', 'ные', 'ный', 'ной', 'ном',
  'ского', 'ская', 'ское', 'ские', 'ский', 'ской', 'ому', 'ему', 'ыми', 'ими', 'его', 'ого', 'ами', 'ями', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ий', 'ый', 'ой', 'ом', 'ем', 'им', 'ым',
  'ов', 'ев', 'ий', 'ей', 'ах', 'ях', 'ям', 'ам', 'ью', 'ия', 'ие', 'ию', 'а', 'я', 'о', 'е', 'ы', 'и', 'у', 'ю', 'ь', 'й',
];

const ENDS = ENDINGS.map((e) => e.toLowerCase().replace(/ё/g, 'е'));
const stemCache = new Map<string, string>();

/** Группы родственных слов, которые по основе не совпадают. */
const GROUPS: string[][] = [
  ['кур', 'куриц', 'курин', 'цыпл', 'бройлер'],
  ['индейк', 'индюш', 'индюк'],
  ['свин', 'свиной', 'свинин'],
  ['говяд', 'говяж', 'телят', 'телячь'],
  ['баран', 'баранин', 'ягнят'],
  ['картошк', 'картофел', 'картох'],
  ['помидор', 'томат'],
  ['огур', 'огурец', 'огурч'],
  ['морков', 'морковк'],
  ['яблок', 'яблоч'],
  ['груш', 'грушев'],
  ['слив', 'сливоч', 'сливк'],
  ['молок', 'молоч'],
  ['сметан', 'сметанн'],
  ['творог', 'творож'],
  ['греч', 'гречк', 'гречнев', 'гречнев'],
  ['овс', 'овсян', 'геркулес'],
  ['рис', 'рисов'],
  ['пшен', 'пшенич', 'пшённ'],
  ['мёд', 'мед', 'медов'],
  ['хлеб', 'хлебц', 'батон', 'булк'],
  ['сыр', 'сырн', 'сырок'],
  ['яйц', 'яичн', 'яичниц', 'омлет'],
  ['рыб', 'рыбн', 'лосос', 'сёмг', 'семг'],
  ['масл', 'масляный', 'маслян'],
  ['сахар', 'сахарн'],
  ['шоколад', 'шоколадн'],
  ['клубник', 'земляник'],
  ['малин', 'малинов'],
  ['варень', 'джем', 'конфитюр', 'повидл'],
  ['газировк', 'лимонад', 'газирован'],
  ['кофе', 'капучино', 'латте', 'американо', 'эспрессо'],
  ['йогурт', 'йогуртов'],
  ['кефир', 'кефирн'],
];

const GROUP_OF = new Map<string, number>();
GROUPS.forEach((g, i) =>
  g.forEach((w) => {
    GROUP_OF.set(norm(w), i);
    GROUP_OF.set(stem(w), i);
  }),
);

function norm(s: string) {
  return s.toLowerCase().replace(/ё/g, 'е');
}

/** Основа слова: без окончания, но не короче трёх букв. */
export function stem(word: string): string {
  const hit = stemCache.get(word);
  if (hit !== undefined) return hit;
  const w = norm(word);
  let out = w;
  if (w.length > 3) {
    for (const e of ENDS) {
      if (w.length - e.length >= 3 && w.endsWith(e)) {
        out = w.slice(0, -e.length);
        break;
      }
    }
  }
  if (stemCache.size > 60_000) stemCache.clear();
  stemCache.set(word, out);
  return out;
}

export function tokens(text: string): string[] {
  return norm(text)
    .split(/[^a-zа-я0-9]+/)
    .filter((t) => t && !STOP.has(t));
}

const LAT: Record<string, string> = { a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'дж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'кс', y: 'и', z: 'з' };
/** Латинские названия (TEOS, Danone) находятся и по русскому написанию («теос», «данон»). */
const toCyr = (w: string) => w.replace(/[a-z]/g, (c) => LAT[c]);

const stems = (text: string) => tokens(text).flatMap((t) => (/[a-z]/.test(t) ? [stem(t), stem(toCyr(t))] : [stem(t)]));

const commonPrefix = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

/** Не более одной замены/вставки/пропуска буквы. */
function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
}

/** 3 — слово в слово, 2 — одна основа или родственные слова, 1 — похоже (начало или опечатка), 0 — нет. */
export function stemMatch(q: string, d: string): 0 | 1 | 2 | 3 {
  if (q === d) return 3;
  const gq = GROUP_OF.get(q);
  if (gq != null && gq === GROUP_OF.get(d)) return 2;
  const min = Math.min(q.length, d.length);
  const common = commonPrefix(q, d);
  if (min >= 4 && common === min) return 2; // «малин» и «малинов»
  if (min >= 5 && common >= min - 1 && common >= 4) return 1; // «яблок» и «яблоч»
  if (q.length >= 5 && d.length >= 5 && oneTypo(q, d)) return 1; // опечатка
  // запрос ещё печатается: «тв» → «творог», «малин» → «малины», «творо» → «творог»
  if (q.length >= 2 && d.startsWith(q)) return 2;
  return 0;
}

/** Основы названия и «подпись» для быстрого отсева: маска первых букв и номера групп родственных слов. */
type Doc = { s: string[]; mask: number; groups: number[] };
const bit = (ch: string) => 1 << (ch.charCodeAt(0) % 31);
const cache = new Map<string, Doc>();
function cachedStems(text: string): Doc {
  let v = cache.get(text);
  if (!v) {
    const s = stems(text);
    let mask = 0;
    const groups: number[] = [];
    for (const w of s) {
      if (w) mask |= bit(w[0]);
      const g = GROUP_OF.get(w);
      if (g != null) groups.push(g);
    }
    v = { s, mask, groups };
    if (cache.size > 80_000) cache.clear();
    cache.set(text, v);
  }
  return v;
}

export type Scored = { score: number; all: boolean };

/**
 * Оценка совпадения названия с запросом. all — найдены все слова запроса (в любом порядке и формах).
 * Чем больше точных совпадений и чем короче название, тем выше score.
 */
export function matchScore(query: string, name: string): Scored {
  return scoreStems(stems(query), name);
}

/** strict: бросаем документ, как только какое-то слово запроса не нашлось (быстрый путь, когда нужны только полные совпадения). */
function scoreStems(q: string[], name: string, strict = false): Scored {
  if (!q.length) return { score: 0, all: true };
  const doc = cachedStems(name);
  const d = doc.s;
  let total = 0;
  let found = 0;
  for (const qs of q) {
    let best = 0;
    const g = GROUP_OF.get(qs);
    // первая буква или группа не совпали ни у одного слова: дальше сравнивать нет смысла
    if (qs && ((doc.mask & bit(qs[0])) !== 0 || (g != null && doc.groups.includes(g)))) {
      for (const ds of d) {
        const m = stemMatch(qs, ds);
        if (m > best) best = m;
        if (best === 3) break;
      }
    }
    if (best > 0) found++;
    else if (strict) return { score: 0, all: false };
    total += best;
  }
  const first = d[0] != null && q.some((qs) => stemMatch(qs, d[0]) >= 2) ? 1 : 0;
  return { score: total * 10 + first * 5 - Math.min(d.length, 8) * 0.1, all: found === q.length };
}

/** Фильтрует и сортирует: сначала где совпали все слова, если таких нет — где совпала хотя бы половина. */
export function searchRank<T>(items: T[], query: string, nameOf: (t: T) => string, tie?: (a: T, b: T) => number): T[] {
  const qs = stems(query);
  let hits: { it: T; score: number }[] = [];
  for (const it of items) {
    const r = scoreStems(qs, nameOf(it), true);
    if (r.all) hits.push({ it, score: r.score });
  }
  if (!hits.length) {
    // полных совпадений нет: показываем те, где совпала хотя бы половина слов
    const need = Math.max(1, Math.ceil(qs.length / 2));
    hits = [];
    for (const it of items) {
      const r = scoreStems(qs, nameOf(it));
      if (r.score >= need * 10) hits.push({ it, score: r.score });
    }
  }
  return hits.sort((a, b) => b.score - a.score || (tie ? tie(a.it, b.it) : 0)).map((h) => h.it);
}
