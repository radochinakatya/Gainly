import { router } from 'expo-router';
import { today } from '../../shared/lib/dates';
import { dayForDate, getActivePlan } from './repo';
import { useSession } from './session';

/**
 * Начать тренировку: день плана на сегодня (или выбранный день) → активная тренировка.
 * Если тренировка уже идёт, просто возвращаемся к ней.
 */
export async function beginWorkout(dayId?: string) {
  const s = useSession.getState();
  if (s.session) {
    router.push('/workouts/active');
    return;
  }
  const plan = await getActivePlan();
  const day = plan ? (dayId ? plan.days.find((d) => d.id === dayId) : dayForDate(plan, today())) : undefined;
  if (plan && day) await s.start(day, plan);
  else await s.startEmpty('Тренировка');
  router.push('/workouts/active');
}
