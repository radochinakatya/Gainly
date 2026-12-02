import type { Nutrients } from '../../../shared/db/types';

export type MacroField = 'kcal' | 'protein' | 'fat' | 'carbs' | 'fiber';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Калории по БЖУ: 4·Б + 9·Ж + 4·У. */
export const kcalOf = (n: Pick<Nutrients, 'protein' | 'fat' | 'carbs'>) => Math.round(4 * n.protein + 9 * n.fat + 4 * n.carbs);

/**
 * Правка значений порции. Меняешь белки, жиры или углеводы — калории сдвигаются на разницу
 * (уменьшил белок на 10 г, ушло 40 ккал; жиры — 9 ккал на грамм). Калории можно задать и вручную, БЖУ при этом не трогаем.
 */
const KCAL_PER_GRAM = { protein: 4, fat: 9, carbs: 4 } as const;

export function editMacro(n: Nutrients, field: MacroField, value: number): Nutrients {
  const v = Math.max(0, value);
  if (field === 'kcal') return { ...n, kcal: Math.round(v) };
  if (field === 'fiber') return { ...n, fiber: r1(v) };
  const next = r1(v);
  const delta = (next - n[field]) * KCAL_PER_GRAM[field];
  return { ...n, [field]: next, kcal: Math.max(0, Math.round(n.kcal + delta)) };
}

/** Значения порции → «на 100 г», чтобы запись помнила свои числа и пересчитывалась при смене граммов. */
export function per100From(portion: Nutrients, grams: number): Nutrients {
  const k = grams > 0 ? 100 / grams : 0;
  return { kcal: portion.kcal * k, protein: portion.protein * k, fat: portion.fat * k, carbs: portion.carbs * k, fiber: portion.fiber * k };
}

/** Совпадают ли два набора КБЖУ с точностью до округления: чтобы понять, правили ли вручную. */
export const sameMacros = (a: Nutrients, b: Nutrients) => (['kcal', 'protein', 'fat', 'carbs'] as const).every((k) => Math.abs(a[k] - b[k]) < 0.05);
