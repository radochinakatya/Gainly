import type { Product } from '../types';
import rows from '../../../features/nutrition/catalog/products.json';

/**
 * Встроенный каталог популярных в России продуктов: Open Food Facts (ODbL) и calorizator.ru.
 * Собирается скриптом scripts/build-catalog.mjs. Строка: [название, бренд, ккал, Б, Ж, У, клетчатка, штрихкод, источник].
 */
type Row = [string, string, number, number, number, number, number, string, string];

/** Устойчивый id: не меняется при пересборке каталога, поэтому записи дневника не теряют связь с продуктом. */
export function catalogId(name: string, brand: string, barcode: string): string {
  if (barcode) return `cat-${barcode}`;
  let h = 5381;
  for (const ch of `${name}|${brand}`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `cat-${h.toString(36)}`;
}

const LIQUID = /(молоко|кефир|сок|напиток|вода|чай|кофе|кола|лимонад|нектар|квас|пиво|вино|йогурт питьевой|ряженка|сливки|компот|морс|бульон|масло|соус)/i;

/** Жидкость определяем по слову, а не по подстроке: «кола» не должна находиться в «шоколад», «сок» в «в собственном соку». */
const LIQUID_WORD = /(?<![а-яё])(молоко|кефир|сок|напиток|вода|чай|кофе|кола|лимонад|нектар|квас|пиво|ряженка|компот|морс)(?![а-яё]{3})/i;
const isLiquid = (name: string) => LIQUID.test(name) && LIQUID_WORD.test(name) && !/(сыр|творог|крем|паста)/i.test(name) && !/\sв\s+(?:собственном\s+)?со[кч]/i.test(name);

export const CATALOG_PRODUCTS: Product[] = (rows as Row[]).map(([name, brand, kcal, protein, fat, carbs, fiber, barcode]) => ({
  id: catalogId(name, brand, barcode),
  name,
  ...(brand ? { brand } : {}),
  per100: { kcal, protein, fat, carbs, fiber },
  unit: isLiquid(name) ? 'ml' : 'g',
  source: 'catalog',
  ...(barcode ? { barcode } : {}),
}));
