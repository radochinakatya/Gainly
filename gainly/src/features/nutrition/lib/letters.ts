const RU = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯ';

export function firstLetter(name: string): string {
  const ch = name.trim().replace(/ё/gi, 'е').charAt(0).toUpperCase();
  if (!ch) return '#';
  if (RU.includes(ch)) return ch === 'Е' ? 'Е' : ch;
  if (/[A-Z]/.test(ch)) return ch;
  if (/[0-9]/.test(ch)) return '#';
  return '#';
}

export function lettersOf(names: string[]): string[] {
  const set = new Set(names.map(firstLetter));
  return [...RU.split(''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), '#'].filter((l) => set.has(l));
}

export function indexOfLetter<T>(list: T[], letter: string, nameOf: (item: T) => string): number {
  return list.findIndex((item) => firstLetter(nameOf(item)) === letter);
}
