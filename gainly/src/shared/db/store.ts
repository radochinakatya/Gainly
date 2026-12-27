import { create } from 'zustand';

/** Таблицы по ТЗ (Dexie → SQLite). Для каждой перечислены индексируемые поля. */
export const TABLES = {
  products: ['name', 'barcode', 'source', 'brand', 'search'],
  recipes: ['name'],
  dishes: ['name', 'meal'],
  foodEntries: ['date', 'meal'],
  mealFeelings: ['date', 'meal'],
  habits: ['archived', 'order'],
  habitLogs: ['habitId', 'date'],
  exercises: ['name', 'muscle'],
  plans: ['active'],
  workouts: ['date', 'finishedAt'],
  measurements: ['date'],
  photos: ['date'],
  meta: [],
} as const satisfies Record<string, readonly string[]>;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

export type Doc = { id: string };
type Scalar = string | number | boolean | null;
export type Query = {
  eq?: Record<string, Scalar>;
  gte?: Record<string, string | number>;
  lte?: Record<string, string | number>;
  orderBy?: string;
  desc?: boolean;
  limit?: number;
};

export type IndexRow = { id: string } & Record<string, Scalar>;

export interface Store {
  put<T extends Doc>(table: TableName, doc: T): Promise<void>;
  putMany<T extends Doc>(table: TableName, docs: T[]): Promise<void>;
  get<T extends Doc>(table: TableName, id: string): Promise<T | undefined>;
  /** Несколько документов одним запросом, в том же порядке, что и ids. Нет записи — пропускаем. */
  getMany<T extends Doc>(table: TableName, ids: string[]): Promise<T[]>;
  remove(table: TableName, id: string): Promise<void>;
  query<T extends Doc>(table: TableName, q?: Query): Promise<T[]>;
  count(table: TableName): Promise<number>;
  /** Индексные поля без разбора JSON: для поиска по каталогу. */
  listIndex(table: TableName): Promise<IndexRow[]>;
  /** Все таблицы целиком: для резервной копии. */
  dump(): Promise<Record<TableName, Doc[]>>;
  /** Заменяет все данные (восстановление и «удалить всё»). */
  restore(data: Partial<Record<TableName, Doc[]>>): Promise<void>;
}

/** Индексные поля хранятся числами/строками: boolean → 0/1. */
export const norm = (v: unknown) => (v === true ? 1 : v === false ? 0 : v === undefined ? null : v);

/** Нормализованная строка поиска: нижний регистр и «е» вместо «ё». */
export const searchText = (name: unknown, brand?: unknown) =>
  `${typeof name === 'string' ? name : ''} ${typeof brand === 'string' ? brand : ''}`.toLowerCase().replace(/ё/g, 'е').trim();

/** Счётчик изменений: экраны перечитывают данные, когда он растёт. */
export const useDbVersion = create<{ version: number; bump: () => void }>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));

/** Растёт при каждой записи в таблицу продуктов: по нему сбрасывается поисковый кэш. */
let productsStamp = 0;
export const getProductsStamp = () => productsStamp;

let notifyPause = 0;
let notifyPending = false;

/** На время пакетной записи каталога экраны не перечитываются после каждой пачки. */
export function pauseDbNotify() {
  notifyPause++;
}
export function resumeDbNotify() {
  notifyPause = Math.max(0, notifyPause - 1);
  if (notifyPause === 0 && notifyPending) {
    notifyPending = false;
    useDbVersion.getState().bump();
  }
}

function notify() {
  if (notifyPause > 0) {
    notifyPending = true;
    return;
  }
  useDbVersion.getState().bump();
}

/** Оборачивает хранилище и сообщает подписчикам о каждой записи. */
export class ReactiveStore implements Store {
  constructor(private readonly inner: Store) {}
  /** Метка продуктов растёт ещё и после записи: чтение, начавшееся посреди записи, не должно застрять в кэше. */
  private done<T>(p: Promise<T>, products = false) {
    return p.then((r) => {
      if (products) productsStamp++;
      notify();
      return r;
    });
  }
  put<T extends Doc>(t: TableName, d: T) { if (t === 'products') productsStamp++; return this.done(this.inner.put(t, d), t === 'products'); }
  putMany<T extends Doc>(t: TableName, d: T[]) { if (t === 'products') productsStamp++; return this.done(this.inner.putMany(t, d), t === 'products'); }
  get<T extends Doc>(t: TableName, id: string) { return this.inner.get<T>(t, id); }
  getMany<T extends Doc>(t: TableName, ids: string[]) { return this.inner.getMany<T>(t, ids); }
  remove(t: TableName, id: string) { if (t === 'products') productsStamp++; return this.done(this.inner.remove(t, id), t === 'products'); }
  query<T extends Doc>(t: TableName, q?: Query) { return this.inner.query<T>(t, q); }
  count(t: TableName) { return this.inner.count(t); }
  listIndex(t: TableName) { return this.inner.listIndex(t); }
  dump() { return this.inner.dump(); }
  restore(d: Partial<Record<TableName, Doc[]>>) { productsStamp++; return this.done(this.inner.restore(d), true); }
}

let current: Store | undefined;
let opener: (() => Promise<Store>) | undefined;
let opening: Promise<Store> | undefined;

/** Тесты подставляют хранилище в памяти. */
export function setStore(store: Store | undefined) {
  current = store ? new ReactiveStore(store) : undefined;
  opening = undefined;
}
export function setStoreOpener(fn: () => Promise<Store>) {
  opener = fn;
}

/** Хранилище приложения. Первый вызов открывает SQLite. */
export async function getStore(): Promise<Store> {
  if (current) return current;
  if (!opener) throw new Error('Хранилище не настроено');
  opening ??= opener()
    .then((s) => (current = new ReactiveStore(s)))
    .catch((e) => {
      opening = undefined;
      throw e;
    });
  return opening;
}
