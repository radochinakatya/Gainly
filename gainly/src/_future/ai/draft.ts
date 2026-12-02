import { create } from 'zustand';
import { AI_ERROR_TEXT, AiError } from './qwen';
import { getApiKey } from './secrets';
import { getAiSettings } from './settings';
import type { Exercise, TrainingPlan } from '../../shared/db/types';
import { addDays, today } from '../../shared/lib/dates';
import { getProfile } from '../../features/profile/repo';
import { finishedWorkouts, listExercises } from '../../features/workouts/repo';
import { aiPlanToTraining, buildHistory, buildLocalPlan, requestPlan, type AiPlanInput } from './plan';

export type PlanDraftState = {
  input: AiPlanInput;
  status: 'idle' | 'loading' | 'done' | 'error';
  plan: TrainingPlan | null;
  created: Exercise[];
  source: 'ai' | 'local';
  error?: string;
  patch: (p: Partial<AiPlanInput>) => void;
  /** Запрашивает план у Qwen (если подключён и включён) или собирает по шаблону. */
  generate: (opts?: { local?: boolean }) => Promise<void>;
  reset: () => void;
};

const DEFAULT_INPUT: AiPlanInput = { goal: 'cut', experience: '1y', daysPerWeek: 3, minutes: 60, place: 'gym', focus: [], limits: '' };

let controller: AbortController | undefined;

export const usePlanDraft = create<PlanDraftState>((set, get) => ({
  input: DEFAULT_INPUT,
  status: 'idle',
  plan: null,
  created: [],
  source: 'ai',
  patch: (p) => set((s) => ({ input: { ...s.input, ...p } })),
  reset: () => set({ status: 'idle', plan: null, created: [], error: undefined }),

  async generate(opts) {
    controller?.abort();
    controller = new AbortController();
    set({ status: 'loading', error: undefined, plan: null });
    try {
      const [profile, ai, apiKey, library, workouts] = await Promise.all([getProfile(), getAiSettings(), getApiKey(), listExercises(), finishedWorkouts(addDays(today(), -56))]);
      const input = { ...get().input, goal: profile?.goal ?? get().input.goal };
      const useAi = !opts?.local && ai.features.plan && !!apiKey;
      if (!useAi) {
        set({ status: 'done', plan: buildLocalPlan(input, library), created: [], source: 'local' });
        return;
      }
      const history = buildHistory(workouts, library);
      const res = await requestPlan({ baseUrl: ai.baseUrl, apiKey, model: ai.model }, input, history, library, { signal: controller.signal });
      const { plan, created } = aiPlanToTraining(res, library, { goal: input.goal, model: ai.model, minutes: input.minutes });
      set({ status: 'done', plan, created, source: 'ai' });
    } catch (e) {
      if (controller?.signal.aborted) return;
      set({ status: 'error', error: e instanceof AiError ? e.message || AI_ERROR_TEXT[e.code] : 'Не получилось собрать план. Попробуй ещё раз' });
    }
  },
}));

export const cancelPlanRequest = () => controller?.abort();
