import { getMeta, META, setMeta } from '../../shared/db/meta';
import { getStore } from '../../shared/db/store';
import type { Macros, Measurement, Profile } from '../../shared/db/types';
import { ageFromBirthYear, calcNorm, DEFAULT_LIFESTYLE } from './lib/calcNorm';

export const getProfile = () => getMeta<Profile | null>(META.profile, null);
export const saveProfile = (p: Profile) => setMeta(META.profile, p);

/** Последний записанный вес (кг) или undefined. */
export async function latestWeight(): Promise<number | undefined> {
  const store = await getStore();
  const rows = await store.query<Measurement>('measurements', { orderBy: 'date', desc: true });
  return rows.find((m) => m.weightKg != null)?.weightKg;
}

/** Расчёт по профилю и весу (без учёта сохранённой и ручной нормы). */
export function calcFor(profile: Profile, weightKg: number, now = new Date()): Macros {
  return calcNorm({
    sex: profile.sex,
    age: ageFromBirthYear(profile.birthYear, now),
    heightCm: profile.heightCm,
    weightKg,
    goal: profile.goal,
    lifestyle: profile.lifestyle ?? DEFAULT_LIFESTYLE,
    deficit: profile.deficit,
  });
}

/** Норма выглядит как настоящая: конечные числа и калории в разумных пределах. */
export const isSaneNorm = (n: Macros | undefined): n is Macros =>
  !!n && [n.kcal, n.protein, n.fat, n.carbs].every((v) => Number.isFinite(v) && v >= 0) && n.kcal >= 800 && n.kcal <= 8000;

/** Профиль с правдоподобными данными: возраст, рост и образ жизни в допустимых пределах. */
export function isProfileValid(p: Profile | null, now = new Date()): p is Profile {
  if (!p) return false;
  const age = ageFromBirthYear(p.birthYear, now);
  return Number.isFinite(age) && age >= 10 && age <= 110 && p.heightCm >= 100 && p.heightCm <= 250 && !!p.name;
}

/**
 * Норма: ручная, если задана; иначе сохранённая при последнем пересчёте; у старых профилей — расчёт на лету.
 * Если сохранённая или ручная норма нереальна (повреждённые данные), считаем заново, а не показываем мусор.
 */
export function normFor(profile: Profile, weightKg: number, now = new Date()): Macros {
  if (isSaneNorm(profile.normOverride)) return profile.normOverride;
  if (isSaneNorm(profile.norm)) return profile.norm;
  return calcFor(profile, weightKg, now);
}

/** Профиль с заново посчитанной нормой для этого веса. */
export function refreshNorm(profile: Profile, weightKg: number, now = new Date()): Profile {
  return { ...profile, norm: calcFor(profile, weightKg, now), normWeightKg: weightKg, normDismissedKg: undefined };
}

/** Сохраняет профиль и пересчитывает норму: когда поменялись цель, активность, пол, возраст или рост. */
export async function saveProfileRecalc(profile: Profile) {
  await saveProfile(refreshNorm(profile, (await latestWeight()) ?? 60));
}

/** Порог, после которого предлагаем пересчитать норму. */
export const NORM_SHIFT_KG = 2;

export type NormShift = { fromKg: number; toKg: number; next: Macros; current: Macros };

/**
 * Вес заметно изменился с тех пор, как считалась норма: предлагаем пересчитать.
 * Ручную норму не трогаем. После «не сейчас» не спрашиваем, пока вес не сдвинется ещё на килограмм.
 */
export function normShift(profile: Profile, weightKg: number | undefined, now = new Date()): NormShift | null {
  if (weightKg == null || profile.normOverride || profile.normWeightKg == null || !profile.norm) return null;
  if (Math.abs(weightKg - profile.normWeightKg) < NORM_SHIFT_KG) return null;
  if (profile.normDismissedKg != null && Math.abs(weightKg - profile.normDismissedKg) < 1) return null;
  const next = calcFor(profile, weightKg, now);
  if (next.kcal === profile.norm.kcal && next.protein === profile.norm.protein) return null;
  return { fromKg: profile.normWeightKg, toKg: weightKg, next, current: profile.norm };
}

export async function acceptNormShift(profile: Profile, weightKg: number) {
  await saveProfile(refreshNorm(profile, weightKg));
}

export async function dismissNormShift(profile: Profile, weightKg: number) {
  await saveProfile({ ...profile, normDismissedKg: weightKg });
}
