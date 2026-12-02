import { getStore } from '../../shared/db/store';
import type { DayKey, Measurement } from '../../shared/db/types';
import { today } from '../../shared/lib/dates';

export type MeasureKey = 'weightKg' | 'waistCm' | 'hipsCm' | 'chestCm' | 'neckCm';
export const MEASURE_ROWS: { key: MeasureKey; name: string; unit: string; step: number }[] = [
  { key: 'weightKg', name: 'Вес', unit: 'кг', step: 0.1 },
  { key: 'waistCm', name: 'Талия', unit: 'см', step: 0.5 },
  { key: 'hipsCm', name: 'Бёдра', unit: 'см', step: 0.5 },
  { key: 'chestCm', name: 'Грудь', unit: 'см', step: 0.5 },
  { key: 'neckCm', name: 'Шея', unit: 'см', step: 0.5 },
];

/** Все замеры, старые сверху. День, где есть только фото, замером не считается. */
export async function listMeasurements(): Promise<Measurement[]> {
  return (await (await getStore()).query<Measurement>('measurements', { orderBy: 'date' })).filter((m) => MEASURE_ROWS.some((r) => m[r.key] != null));
}

export async function saveMeasurement(date: DayKey, values: Partial<Omit<Measurement, 'id' | 'date'>>) {
  const store = await getStore();
  const prev = await store.get<Measurement>('measurements', date);
  await store.put<Measurement>('measurements', { ...prev, ...values, id: date, date });
}

/** Последнее известное значение каждого показателя (не обязательно из одного дня). */
export function lastValues(list: Measurement[], before?: DayKey): Partial<Record<MeasureKey, number>> {
  const out: Partial<Record<MeasureKey, number>> = {};
  for (const m of [...list].reverse()) {
    if (before && m.date >= before) continue;
    for (const { key } of MEASURE_ROWS) if (out[key] == null && m[key] != null) out[key] = m[key];
  }
  return out;
}

/** Последнее значение показателя и дата замера. */
export function latestOf(list: Measurement[], key: MeasureKey): { value: number; date: DayKey } | undefined {
  for (const m of [...list].reverse()) if (m[key] != null) return { value: m[key] as number, date: m.date };
  return undefined;
}

export const todayKey = today;
