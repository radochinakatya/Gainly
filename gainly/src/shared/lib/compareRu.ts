/** Один collator на всё приложение: на Android Hermes каждый localeCompare создаёт новый ICU-объект и может надолго остановить JS. */
const ruCollator = new Intl.Collator('ru');

export const compareRu = (a: string, b: string) => ruCollator.compare(a, b);
