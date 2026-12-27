import type { DayKey, Nutrients, Workout } from '../../shared/db/types';
import { formatDate } from '../../shared/lib/dates';
import { formatNumber, plural } from '../../shared/lib/format';

export function workoutShareText(w: Workout, extra: { minutes: number; tonnage: number; records: number }): string {
  const sets = w.sets.filter((s) => !s.warmup).length;
  const lines = [
    `Gainly: ${w.title}`,
    `${formatDate(w.date)}, ${extra.minutes} мин`,
    `Тоннаж ${formatNumber(Math.round(extra.tonnage))} кг, ${sets} ${plural(sets, ['подход', 'подхода', 'подходов'])}`,
  ];
  if (extra.records) lines.push(`${extra.records} ${plural(extra.records, ['рекорд', 'рекорда', 'рекордов'])}`);
  if (w.note) lines.push(w.note);
  return lines.join('\n');
}

export function dayShareText(date: DayKey, eaten: Nutrients, norm: { kcal: number; protein: number }): string {
  return [
    `Gainly: ${formatDate(date)}`,
    `${formatNumber(Math.round(eaten.kcal))} ккал из ${formatNumber(norm.kcal)}`,
    `Белок ${formatNumber(Math.round(eaten.protein))} г из ${formatNumber(norm.protein)} г`,
  ].join('\n');
}
