import { getMeta, META, setMeta } from '../../shared/db/meta';

export type PinKind = 'recipe' | 'dish' | 'exercise';
export const pinKey = (kind: PinKind, id: string) => `${kind}:${id}`;

export const pinIds = () => getMeta<string[]>(META.pins, []);

export async function togglePin(kind: PinKind, id: string): Promise<boolean> {
  const key = pinKey(kind, id);
  const ids = await pinIds();
  const next = ids.includes(key) ? ids.filter((x) => x !== key) : [...ids, key];
  await setMeta(META.pins, next);
  return next.includes(key);
}

export const isPinned = (ids: string[], kind: PinKind, id: string) => ids.includes(pinKey(kind, id));

/** Закреплённые сверху, затем исходный порядок. */
export function sortPinned<T>(list: T[], ids: string[], kind: PinKind, idOf: (item: T) => string): T[] {
  return [...list].sort((a, b) => Number(isPinned(ids, kind, idOf(b))) - Number(isPinned(ids, kind, idOf(a))));
}
