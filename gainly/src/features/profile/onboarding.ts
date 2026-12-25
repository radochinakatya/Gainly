import { create } from 'zustand';
import { deleteMeta, getMeta, setMeta } from '../../shared/db/meta';
import type { Goal, Lifestyle, Profile } from '../../shared/db/types';
import { today } from '../../shared/lib/dates';
import { saveMeasurement } from '../progress/repo';
import { ageFromBirthYear, bmiOf, calcNormDetails, DEFAULT_DEFICIT, DEFAULT_LIFESTYLE } from './lib/calcNorm';
import { getProfile, refreshNorm, saveProfile } from './repo';

export type Draft = {
  name: string;
  sex: 'f' | 'm';
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  lifestyle: Lifestyle;
  goal: Goal;
  deficit: number;
  /** Подтверждение: 18+, не беременна и не кормит, нет РПП и медицинских ограничений. */
  consent: boolean;
};

type Store = { draft: Draft; set: (patch: Partial<Draft>) => void; setLifestyle: (patch: Partial<Lifestyle>) => void; reset: () => void };

const INITIAL: Draft = { name: '', sex: 'f', birthYear: null, heightCm: null, weightKg: null, lifestyle: DEFAULT_LIFESTYLE, goal: 'cut', deficit: DEFAULT_DEFICIT, consent: false };
const DRAFT_KEY = 'onboardingDraft';

let draftTimer: ReturnType<typeof setTimeout> | undefined;
const persistDraft = (draft: Draft) => {
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    void setMeta(DRAFT_KEY, draft).catch(() => undefined);
  }, 250);
};

export const useOnboarding = create<Store>((set) => ({
  draft: INITIAL,
  set: (patch) =>
    set((s) => {
      const draft = { ...s.draft, ...patch };
      persistDraft(draft);
      return { draft };
    }),
  setLifestyle: (patch) =>
    set((s) => {
      const draft = { ...s.draft, lifestyle: { ...s.draft.lifestyle, ...patch } };
      persistDraft(draft);
      return { draft };
    }),
  reset: () => {
    if (draftTimer) clearTimeout(draftTimer);
    set({ draft: INITIAL });
    void deleteMeta(DRAFT_KEY).catch(() => undefined);
  },
}));

/** Поднимает черновик анкеты после выгрузки приложения. */
export async function hydrateOnboarding() {
  const saved = await getMeta<Partial<Draft> | null>(DRAFT_KEY, null);
  if (!saved) return;
  useOnboarding.setState({ draft: { ...INITIAL, ...saved, lifestyle: { ...DEFAULT_LIFESTYLE, ...saved.lifestyle } } });
}

/** Допустимые значения: те же, что у калькулятора shirmanova.ru (возраст 18–80, рост 130–220, вес 30–250). */
export const LIMITS = { age: [18, 80], height: [130, 220], weight: [30, 250] } as const;

/** Проверка первого шага: возвращает текст ошибки поля или undefined. */
export function validateAbout(d: Draft, now = new Date()) {
  const year = now.getFullYear();
  const [minAge, maxAge] = LIMITS.age;
  return {
    name: d.name.trim() ? undefined : 'Напиши, как к тебе обращаться',
    birthYear: d.birthYear != null && d.birthYear >= year - maxAge && d.birthYear <= year - minAge ? undefined : `Возраст от ${minAge} до ${maxAge} лет`,
    heightCm: d.heightCm != null && d.heightCm >= LIMITS.height[0] && d.heightCm <= LIMITS.height[1] ? undefined : `Рост от ${LIMITS.height[0]} до ${LIMITS.height[1]} см`,
    weightKg: d.weightKg != null && d.weightKg >= LIMITS.weight[0] && d.weightKg <= LIMITS.weight[1] ? undefined : `Вес от ${LIMITS.weight[0]} до ${LIMITS.weight[1]} кг`,
  };
}
export const aboutValid = (d: Draft, now = new Date()) => Object.values(validateAbout(d, now)).every((e) => !e);

/** Норма по черновику: те же числа, что и в профиле после сохранения. */
export function draftNorm(d: Draft, now = new Date()) {
  return calcNormDetails({
    sex: d.sex,
    age: ageFromBirthYear(d.birthYear ?? now.getFullYear() - 30, now),
    heightCm: d.heightCm ?? 165,
    weightKg: d.weightKg ?? 60,
    goal: d.goal,
    lifestyle: d.lifestyle,
    deficit: d.deficit,
  });
}

export const draftBmi = (d: Draft) => (d.weightKg && d.heightCm ? bmiOf(d.weightKg, d.heightCm) : 22);

/** Профиль из черновика (без нормы). Бросает ошибку, если данные не прошли проверку: так мусор не попадёт в базу. */
export function profileFromDraft(d: Draft, now = new Date()): Profile {
  if (!aboutValid(d, now) || !d.consent) throw new Error('Анкета заполнена не полностью');
  return {
    name: d.name.trim(),
    sex: d.sex,
    birthYear: d.birthYear!,
    heightCm: d.heightCm!,
    lifestyle: d.lifestyle,
    goal: d.goal,
    deficit: d.deficit,
    createdAt: now.toISOString(),
  };
}

/**
 * Сохраняет профиль и стартовый вес, потом перечитывает их из базы:
 * если что-то не записалось, экран получит ошибку, а не пустой профиль.
 */
export async function finishOnboarding(d: Draft) {
  const profile = refreshNorm(profileFromDraft(d), d.weightKg!);
  await saveProfile(profile);
  await saveMeasurement(today(), { weightKg: d.weightKg! });
  const back = await getProfile();
  if (!back || back.heightCm !== d.heightCm || back.birthYear !== d.birthYear) throw new Error('Не удалось сохранить данные');
  await deleteMeta(DRAFT_KEY);
  return back;
}
