import { router } from 'expo-router';
import { create } from 'zustand';
import type { DishItem, Meal } from '../../shared/db/types';
import { formatDate } from '../../shared/lib/dates';
import type { DishSuggestion } from './repo';
import type { FoodItem } from './types';

type PickerState = {
  /** Кому вернуть выбранный продукт: рецепту или блюду. */
  onPick: ((item: FoodItem) => void) | null;
  /** Куда вернуть считанный штрихкод (экран «Свой продукт»). */
  onBarcode: ((code: string) => void) | null;
};

export const usePicker = create<PickerState>(() => ({ onPick: null, onBarcode: null }));

/** Открывает поиск в режиме выбора: нажатие на продукт возвращает его вызвавшему экрану. */
export function pickFood(cb: (item: FoodItem) => void) {
  usePicker.setState({ onPick: cb });
  router.push({ pathname: '/food/search', params: { pick: '1' } });
}

export function pickBarcode(cb: (code: string) => void) {
  usePicker.setState({ onBarcode: cb });
  router.push({ pathname: '/food/scan', params: { attach: '1' } });
}

/** Заготовка нового блюда: из приёма пищи или из подсказки «Сохранить как блюдо?». */
type DishDraft = { name: string; meal: Meal; items: DishItem[]; note?: string };
export const useDishDraft = create<{ draft: DishDraft | null; set: (d: DishDraft | null) => void }>((set) => ({ draft: null, set: (draft) => set({ draft }) }));

const MEAL_GEN: Record<Meal, string> = { breakfast: 'завтраков', lunch: 'обедов', snack: 'перекусов', dinner: 'ужинов' };

/** «27, 28 и 29 октября» (если дни из одного месяца), иначе полные даты. */
export function joinDates(dates: string[]): string {
  const months = new Set(dates.map((d) => d.slice(0, 7)));
  if (months.size === 1) {
    const nums = dates.map((d) => String(Number(d.slice(8))));
    const month = formatDate(dates[dates.length - 1]).split(' ')[1];
    return (nums.length > 1 ? nums.slice(0, -1).join(', ') + ' и ' + nums[nums.length - 1] : nums[0]) + ' ' + month;
  }
  return dates.map(formatDate).join(', ');
}

/** Заготовка блюда из подсказки: «Собрано из 3 завтраков 27, 28 и 29 октября». */
export function draftFromSuggestion(s: DishSuggestion): DishDraft {
  const unit = MEAL_GEN[s.meal];
  return { name: '', meal: s.meal, items: s.items, note: 'Собрано из ' + s.days + ' ' + unit + ' ' + joinDates(s.dates) + '. Граммы средние, поправь, если нужно.' };
}
