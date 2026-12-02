import { router } from 'expo-router';
import { create } from 'zustand';
import type { Exercise } from '../../shared/db/types';

type State = { onPick: ((list: Exercise[]) => void) | null; ctaLabel: string; exclude: string[] };

export const useExercisePicker = create<State>(() => ({ onPick: null, ctaLabel: 'Добавить', exclude: [] }));

/** Открывает выбор упражнений; результат вернётся в `cb`. `exclude` — уже добавленные (отмечаются «в шаблоне»). */
export function pickExercises(cb: (list: Exercise[]) => void, opts: { ctaLabel?: string; exclude?: string[] } = {}) {
  useExercisePicker.setState({ onPick: cb, ctaLabel: opts.ctaLabel ?? 'Добавить в шаблон', exclude: opts.exclude ?? [] });
  router.push('/workouts/exercises');
}
