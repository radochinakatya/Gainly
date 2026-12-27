import { useSession } from '../../features/workouts/session';

/** Нижний запас под вкладки: с полоской тренировки он выше. */
export function useTabPad() {
  const session = useSession((s) => s.session);
  return session ? 176 : 120;
}
