// Потоково читает полную выгрузку Open Food Facts (CSV, ~1 ГБ в архиве), не сохраняя её на диск,
// и оставляет продукты, продающиеся в России: node scripts/off-dump.mjs <куда-сохранить.json>
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { writeFileSync } from 'node:fs';

const URL_ = 'https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz';
const out = process.argv[2] ?? 'off-ru.json';
const res = await fetch(URL_, { headers: { 'User-Agent': 'GainlyCatalogBuild/1.0 (personal app, one-off build)' } });
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const rl = createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()), crlfDelay: Infinity });

let cols = null;
let idx = {};
const rows = [];
let n = 0;
for await (const line of rl) {
  const f = line.split('\t');
  if (!cols) {
    cols = f;
    for (const k of ['code', 'product_name', 'brands', 'countries_tags', 'energy-kcal_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'unique_scans_n', 'lang']) idx[k] = cols.indexOf(k);
    console.log('колонки найдены:', JSON.stringify(idx));
    continue;
  }
  if (++n % 200000 === 0) process.stdout.write(`\r${n} строк, найдено ${rows.length}`);
  if (!f[idx.countries_tags]?.includes('en:russia')) continue;
  rows.push({ code: f[idx.code], product_name: f[idx.product_name], brands: f[idx.brands], kcal: f[idx['energy-kcal_100g']], p: f[idx.proteins_100g], f: f[idx.fat_100g], c: f[idx.carbohydrates_100g], fiber: f[idx.fiber_100g], scans: Number(f[idx.unique_scans_n]) || 0 });
}
writeFileSync(out, JSON.stringify(rows));
console.log(`\nготово: ${n} строк, для России ${rows.length}`);
