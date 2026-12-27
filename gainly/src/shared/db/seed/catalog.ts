import type { Product } from '../types';

/**
 * Встроенный каталог популярных в России продуктов: Open Food Facts (ODbL) и calorizator.ru.
 * Собирается скриптом scripts/build-catalog.mjs. Строка: [название, бренд, ккал, Б, Ж, У, клетчатка, штрихкод, источник].
 * JSON лежит отдельным файлом и не разбирается вместе с JS-бандлом.
 */
type Row = [string, string, number, number, number, number, number, string, string];

/** Устойчивый id: не меняется при пересборке каталога, поэтому записи дневника не теряют связь с продуктом. */
export function catalogId(name: string, brand: string, barcode: string): string {
  if (barcode) return `cat-${barcode}`;
  let h = 5381;
  for (const ch of `${name}|${brand}`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `cat-${h.toString(36)}`;
}

const LIQUID =
  /(молоко|кефир|сок|напиток|вода|чай|кофе|кола|лимонад|нектар|квас|пиво|вино|йогурт питьевой|ряженка|сливки|компот|морс|бульон|масло|соус)/i;

/** Жидкость определяем по слову, а не по подстроке: «кола» не должна находиться в «шоколад», «сок» в «в собственном соку». */
const LIQUID_WORD =
  /(?<![а-яё])(молоко|кефир|сок|напиток|вода|чай|кофе|кола|лимонад|нектар|квас|пиво|ряженка|компот|морс)(?![а-яё]{3})/i;
const isLiquid = (name: string) =>
  LIQUID.test(name) &&
  LIQUID_WORD.test(name) &&
  !/(сыр|творог|крем|паста)/i.test(name) &&
  !/\sв\s+(?:собственном\s+)?со[кч]/i.test(name);

export function productFromRow([
  name,
  brand,
  kcal,
  protein,
  fat,
  carbs,
  fiber,
  barcode,
]: Row): Product {
  return {
    id: catalogId(name, brand, barcode),
    name,
    ...(brand ? { brand } : {}),
    per100: { kcal, protein, fat, carbs, fiber },
    unit: isLiquid(name) ? 'ml' : 'g',
    source: 'catalog',
    ...(barcode ? { barcode } : {}),
  };
}

let rowsCache: Row[] | null = null;
let productsCache: Product[] | null = null;

async function readCatalogRows(): Promise<Row[]> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const bundled = require('../../../../assets/catalog/products.catalog') as Row[] | number;
  if (Array.isArray(bundled)) return bundled;
  const { Asset } = await import('expo-asset');
  const asset = Asset.fromModule(bundled);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  return JSON.parse(await readCatalogText(uri)) as Row[];
}

/** На вебе Metro отдаёт каталог по относительному адресу, а File.text там нет. */
async function readCatalogText(uri: string): Promise<string> {
  if (typeof fetch === 'function') {
    try {
      const res = await fetch(uri);
      if (res.ok) return await res.text();
    } catch {
      /* на телефоне локальный файл читается через File */
    }
  }
  const { File } = await import('expo-file-system');
  return new File(uri).text();
}

export async function loadCatalogRows(): Promise<Row[]> {
  rowsCache ??= await readCatalogRows();
  return rowsCache;
}

/** Не считать 17 тысяч карточек при импорте модуля: первый вызов, потом кэш. */
export async function getCatalogProducts(): Promise<Product[]> {
  productsCache ??= (await loadCatalogRows()).map((row) => productFromRow(row));
  return productsCache;
}

export async function catalogLength(): Promise<number> {
  return (await loadCatalogRows()).length;
}

/** Порция каталога. Так первый запуск не считает все карточки одним заходом. */
export async function catalogSlice(start: number, end: number): Promise<Product[]> {
  return (await loadCatalogRows()).slice(start, end).map((row) => productFromRow(row));
}
