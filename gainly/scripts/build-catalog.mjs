// Собирает встроенный каталог продуктов: node scripts/build-catalog.mjs
// Источники: Open Food Facts (ODbL, ru.openfoodfacts.org) и calorizator.ru (общая таблица продуктов).
// Результат: src/features/nutrition/catalog/products.json — строки [название, бренд, ккал, Б, Ж, У, клетчатка, штрихкод, источник].
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const OUT = new URL('../src/features/nutrition/catalog/products.json', import.meta.url);
const UA = 'GainlyCatalogBuild/1.0 (personal app, one-off build)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r1 = (v) => Math.round(v * 10) / 10;

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.ok) return await res.text();
    } catch {}
    await sleep(2000 * (i + 1));
  }
  return null;
}

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

const rows = []; // [name, brand, kcal, p, f, c, fiber, barcode, src]

// ---------- calorizator.ru ----------
async function calorizator() {
  let n = 0;
  for (let page = 0; page < 90; page++) {
    const html = await get(`https://calorizator.ru/product/all?page=${page}`);
    if (!html) break;
    const trs = html.split('<tr class=').slice(1);
    if (!trs.some((t) => t.includes('views-field-field-kcal-value'))) break;
    for (const t of trs) {
      const title = t.match(/views-field-title[\s\S]*?<a [^>]*>([^<]+)<\/a>/);
      const cell = (k) => {
        const m = t.match(new RegExp(`views-field-field-${k}-value">\\s*([\\d.,]+)`));
        return m ? Number(m[1].replace(',', '.')) : NaN;
      };
      const [p, f, c, kcal] = [cell('protein'), cell('fat'), cell('carbohydrate'), cell('kcal')];
      if (!title || [p, f, c, kcal].some(Number.isNaN)) continue;
      rows.push([decode(title[1]), '', Math.round(kcal), r1(p), r1(f), r1(c), 0, '', 'calorizator']);
      n++;
    }
    process.stdout.write(`\rcalorizator ${page + 1}: ${n}`);
    await sleep(700);
  }
  console.log();
}

// ---------- Open Food Facts ----------
const FIELDS = 'code,product_name,product_name_ru,brands,nutriments,unique_scans_n';
function fromOff(p) {
  const n = p.nutriments ?? {};
  const kcal = num(n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0));
  const name = decode(String(p.product_name_ru || p.product_name || ''));
  if (!name || !/[A-Za-zА-Яа-яЁё]/.test(name) || /^\d+$/.test(name) || kcal <= 0 || kcal > 900) return null;
  const protein = num(n.proteins_100g);
  const fat = num(n.fat_100g);
  const carbs = num(n.carbohydrates_100g);
  if (protein + fat + carbs > 105) return null;
  const brand = decode(String(p.brands ?? '').split(',')[0] ?? '');
  return [name, brand, Math.round(kcal), r1(protein), r1(fat), r1(carbs), r1(num(n.fiber_100g)), String(p.code ?? ''), 'off'];
}

async function off(query, pages = 1, size = 50) {
  let n = 0;
  let fails = 0;
  for (let page = 1; page <= pages; page++) {
    const text = await get(`https://ru.openfoodfacts.org/api/v2/search?${query}&page_size=${size}&page=${page}&fields=${FIELDS}`, 4);
    let data;
    try {
      data = JSON.parse(text ?? '');
    } catch {
      // страница не отдалась (сервер перегружен): пропускаем, после пяти подряд останавливаемся
      if (++fails >= 5) break;
      await sleep(5000);
      continue;
    }
    fails = 0;
    const list = data.products ?? [];
    for (const p of list) {
      const row = fromOff(p);
      if (row) {
        rows.push(row);
        n++;
      }
    }
    if (page % 25 === 0) process.stdout.write(`OFF стр. ${page}: ${n}      `);
    if (list.length < size) break;
    await sleep(1300);
  }
  return n;
}

const BRANDS = [
  'teos', 'простоквашино', 'савушкин', 'домик в деревне', 'веселый молочник', 'danone', 'активиа', 'чудо', 'ehrmann', 'эрмигурт', 'fruttis', 'valio', 'hochland', 'viola', 'arla',
  'president', 'сыробогатов', 'брест-литовск', 'радость вкуса', 'экомилк', 'parmalat', 'bonduelle', 'простор', 'вкусвилл', 'самокат', 'перекрёсток', 'лента', 'ашан', 'магнит', 'красная цена',
  'аютинский', 'табрис', 'harrys', 'дарницкий', 'бородинский', 'каравай', 'черемушки', 'коломенский', 'щёлковохлеб', 'хлебный дом', 'русский хлеб', 'x5', 'лаваш',
  'ферма', 'коровка из кореновки', 'белый город', 'милава', 'ольховская', 'unagrande', 'bella', 'cheese', 'cabrales', 'лёгкий', 'ласка', 'тильзитер',
  'мираторг', 'черкизово', 'останкино', 'великолукский мясокомбинат', 'вязанка', 'клинский', 'горячая штучка', 'петруха', 'ярмарка', 'приазовская',
  'nestle', 'ryo', 'mars', 'snickers', 'alpen gold', 'milka', 'россия щедрая душа', 'бабаевский', 'красный октябрь', 'аленка', 'kinder', 'kitkat', 'bounty', 'twix',
  'lays', 'pringles', 'doritos', 'cheetos', 'русская картошка', 'cheetos', 'добрый', 'coca-cola', 'pepsi', 'fanta', 'sprite', 'j7', 'rich', 'фрутоняня', 'агуша', 'тема',
  'makfa', 'макфа', 'увелка', 'мистраль', 'националь', 'sunny', 'олейна', 'слобода', 'heinz', 'махеевъ', 'балтимор', 'балтика', 'жигулевское', 'baikal', 'ясно солнышко',
  'fitnesshock', 'bombbar', 'protein rex', 'bootybar', 'snaq fabriq', 'fit parad', 'молочная страна', 'сибирская коллекция', 'ё батон', 'ёбатон', 'гавриловский', 'яшкино', 'юбилейное',
  'oreo', 'chupa chups', 'tuc', 'лукашинские', 'зелёная линия', 'ecomilk', 'свитлогорье', 'ультрафреш', 'нежный', 'campina', 'bio-max', 'био-баланс', 'имунеле',
];

async function offAll() {
  // самые популярные продукты, продающиеся в России
  console.log('OFF популярные:', await off('countries_tags_en=russia&sort_by=unique_scans_n', Number(process.argv[3] ?? 20)));
  for (const b of BRANDS) {
    const k = await off(`brands_tags=${encodeURIComponent(b.toLowerCase().replace(/\s+/g, '-'))}&countries_tags_en=russia`, 2);
    const k2 = k ? 0 : await off(`brands_tags=${encodeURIComponent(b.toLowerCase().replace(/\s+/g, '-'))}`, 1);
    process.stdout.write(`\r${b}: ${k + k2}               `);
    await sleep(800);
  }
  console.log();
}

// ---------- свод ----------
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();

function merge() {
  const seen = new Map();
  const out = [];
  // сначала продукты с брендами и штрихкодами из Open Food Facts, затем универсальные из calorizator
  const order = [...rows].sort((a, b) => (a[8] === 'off' ? 0 : 1) - (b[8] === 'off' ? 0 : 1));
  for (const r of order) {
    const key = r[7] ? `b:${r[7]}` : `n:${norm(r[0])}|${norm(r[1])}`;
    const nameKey = `n:${norm(r[0])}|${norm(r[1])}`;
    if (seen.has(key) || seen.has(nameKey)) continue;
    seen.set(key, 1);
    seen.set(nameKey, 1);
    out.push(r);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0], 'ru'));
}

/** Полная выгрузка Open Food Facts, сохранённая scripts/off-dump.mjs: node scripts/build-catalog.mjs dump <файл>. */
function fromDumpFile(path) {
  const list = JSON.parse(readFileSync(path, 'utf8')).sort((a, b) => b.scans - a.scans);
  let n = 0;
  for (const r of list) {
    const row = fromOff({ code: r.code, product_name: r.product_name, brands: r.brands, nutriments: { 'energy-kcal_100g': r.kcal === '' ? 0 : r.kcal, proteins_100g: r.p, fat_100g: r.f, carbohydrates_100g: r.c, fiber_100g: r.fiber } });
    if (row) {
      rows.push(row);
      n++;
    }
  }
  console.log('выгрузка OFF:', n);
}

const only = process.argv[2];
if (only !== 'off') await calorizator();
if (only === 'dump') fromDumpFile(process.argv[3]);
else if (only !== 'cal') await offAll();
const list = merge();
mkdirSync(new URL('../src/features/nutrition/catalog/', import.meta.url), { recursive: true });
mkdirSync(new URL('../assets/catalog/', import.meta.url), { recursive: true });
writeFileSync(OUT, JSON.stringify(list));
writeFileSync(new URL('../assets/catalog/products.catalog', import.meta.url), JSON.stringify(list));
console.log(`готово: ${list.length} продуктов (OFF ${list.filter((r) => r[8] === 'off').length}, calorizator ${list.filter((r) => r[8] === 'calorizator').length})`);
