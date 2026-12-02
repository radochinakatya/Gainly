import type { DayKey, Meal } from '../../shared/db/types';
import { dayKey } from '../../shared/lib/dates';
import { REMINDER, scheduleIn } from '../../shared/lib/notifications';
import { MEAL_GEN } from './types';


/** «Через 20 минут спрошу про сытость»: одно напоминание на приём пищи, новая запись его переносит. */
export function scheduleFeelingPrompt(date: DayKey, meal: Meal, minutes = 20) {
  if (date !== dayKey()) return Promise.resolve(false);
  return scheduleIn(`${REMINDER.feeling}${date}-${meal}`, minutes * 60, {
    title: 'Как с сытостью?',
    body: `Отметь, насколько сытно после ${MEAL_GEN[meal]}`,
    data: { kind: 'feeling', date, meal },
  });
}
