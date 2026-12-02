import * as Crypto from 'expo-crypto';

/** crypto.randomUUID() по ТЗ; запасной вариант, когда нативного модуля нет (тесты). */
export function uid(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
}
