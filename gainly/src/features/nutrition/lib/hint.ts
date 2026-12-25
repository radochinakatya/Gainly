import { scale } from '../../../shared/lib/macros';
import type { FoodItem } from '../types';

export type ProteinHint = { item: FoodItem; grams: number; text: string };

const lowerFirst = (s: string) => (s.length > 1 && s[1] === s[1].toUpperCase() && s[1] !== s[1].toLowerCase() ? s : s[0].toLowerCase() + s.slice(1));

/** Что обычно не съедают как «добивку»: сырьё, ингредиенты, добавки. */
const NOT_A_SNACK = /(сыр(ой|ая|ое|ые)\b|мука|отруб|желатин|крахмал|порошок|сухое молоко|белок яич|яичный белок)/i;

/** Разумная порция «за один раз»: сколько реально съесть или выпить. */
function maxPortion(item: FoodItem): number {
  const p = item.per100.protein;
  const name = item.name.toLowerCase();
  if (p >= 45) return 40; // протеиновые батончики и порошки, вяленое мясо
  if (/сыр\b|сыр,|сыр /.test(name) && !/творож|плавлен/.test(name)) return 80;
  if (/яйц|омлет/.test(name)) return 165; // три яйца
  if (/(йогурт|кефир|ряженк|простокваш)/.test(name)) return 350;
  if (/(творог|скир)/.test(name)) return 250;
  if (p >= 25) return 200; // мясо, рыба, птица
  if (p >= 15) return 250;
  return 300;
}

/** Порцию округляем так, как её удобно отмерить: до 10 г мелкую, до 25 г крупную. */
const roundUp = (g: number) => (g <= 100 ? Math.ceil(g / 10) * 10 : Math.ceil(g / 25) * 25);

/**
 * «Добери 28 г белка: творог 5% (175 г)». Граммы порции стоят в скобках, чтобы их не путать с граммами белка.
 * Выбираем продукт, порция которого реально съедобна (по типу продукта)
 * и закрывает недобор с минимумом калорий; привычные продукты из недавних предпочитаем. Если ни один не закрывает всё,
 * предлагаем лучший вариант и честно пишем, сколько белка он даст.
 */
export function proteinHint(missingProtein: number, remainingKcal: number, candidates: FoodItem[]): ProteinHint | undefined {
  const need = Math.round(missingProtein);
  if (need <= 0 || remainingKcal <= 0) return undefined;
  type Option = { item: FoodItem; grams: number; protein: number; kcal: number; covers: boolean; rank: number };
  const options: Option[] = [];
  candidates.forEach((item, rank) => {
    if (item.per100.protein < 8 || item.unit !== 'g' || NOT_A_SNACK.test(item.name)) return;
    const cap = Math.min(maxPortion(item), 400);
    const wanted = roundUp(need / (item.per100.protein / 100));
    const grams = Math.min(cap, Math.max(30, wanted));
    const n = scale(item.per100, grams);
    if (n.kcal > remainingKcal || n.protein < 5) return;
    options.push({ item, grams, protein: n.protein, kcal: n.kcal, covers: grams >= wanted || n.protein >= need * 0.9, rank });
  });
  if (!options.length) return undefined;
  const pool = options.some((o) => o.covers) ? options.filter((o) => o.covers) : options;
  // меньше калорий на грамм белка — лучше; привычные продукты (раньше в списке) получают небольшую скидку
  const cost = (o: Option) => o.kcal / Math.max(o.protein, 1) * (1 + Math.min(o.rank, 20) * 0.01) - (o.rank < 5 ? 0.3 : 0);
  const best = pool.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const gives = Math.round(best.protein);
  const tail = best.covers ? '' : `, это ещё ≈ ${gives} г белка`;
  return { item: best.item, grams: best.grams, text: `Добери ${need} г белка: ${lowerFirst(best.item.name)} (${best.grams} г)${tail}` };
}
