import { norm, searchText, TABLE_NAMES, TABLES, type Doc, type IndexRow, type Query, type Store, type TableName } from './store';

const field = (doc: Doc, key: string) => {
  const rec = doc as unknown as Record<string, unknown>;
  if (key === 'search') return searchText(rec.name, rec.brand);
  return norm(rec[key]);
};

/** Применяет запрос к массиву документов. */
export function applyQuery<T extends Doc>(rows: T[], q: Query = {}): T[] {
  let out = rows.filter((d) => {
    for (const [k, v] of Object.entries(q.eq ?? {})) if (field(d, k) !== norm(v)) return false;
    for (const [k, v] of Object.entries(q.gte ?? {})) {
      const x = field(d, k);
      if (x == null || x < v) return false;
    }
    for (const [k, v] of Object.entries(q.lte ?? {})) {
      const x = field(d, k);
      if (x == null || x > v) return false;
    }
    return true;
  });
  if (q.orderBy) {
    const key = q.orderBy;
    const dir = q.desc ? -1 : 1;
    out = [...out].sort((a, b) => {
      const x = field(a, key);
      const y = field(b, key);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return x < y ? -dir : x > y ? dir : 0;
    });
  }
  return q.limit ? out.slice(0, q.limit) : out;
}

/** Запрос по полю без индекса в SQLite не выполнится, поэтому и в памяти не даём. */
export function assertIndexed(table: TableName, q?: Query) {
  const allowed = new Set<string>(['id', ...TABLES[table]]);
  const used = [...Object.keys(q?.eq ?? {}), ...Object.keys(q?.gte ?? {}), ...Object.keys(q?.lte ?? {}), ...(q?.orderBy ? [q.orderBy] : [])];
  for (const k of used) if (!allowed.has(k)) throw new Error(`Поле «${k}» не индексировано в «${table}»`);
}

/** Хранилище в памяти: для тестов. Ведёт себя как SQLite-версия. */
export class MemoryStore implements Store {
  private tables = new Map<TableName, Map<string, Doc>>(TABLE_NAMES.map((t) => [t, new Map()]));
  private t(name: TableName) {
    return this.tables.get(name)!;
  }
  async put<T extends Doc>(table: TableName, doc: T) {
    this.t(table).set(doc.id, structuredClone(doc));
  }
  async putMany<T extends Doc>(table: TableName, docs: T[]) {
    for (const d of docs) await this.put(table, d);
  }
  async get<T extends Doc>(table: TableName, id: string) {
    const d = this.t(table).get(id);
    return d ? (structuredClone(d) as T) : undefined;
  }
  async getMany<T extends Doc>(table: TableName, ids: string[]) {
    const out: T[] = [];
    for (const id of ids) {
      const d = this.t(table).get(id);
      if (d) out.push(structuredClone(d) as T);
    }
    return out;
  }
  async remove(table: TableName, id: string) {
    this.t(table).delete(id);
  }
  async query<T extends Doc>(table: TableName, q?: Query) {
    assertIndexed(table, q);
    return applyQuery([...this.t(table).values()].map((d) => structuredClone(d) as T), q);
  }
  async count(table: TableName) {
    return this.t(table).size;
  }
  async listIndex(table: TableName) {
    return [...this.t(table).values()].map((d) => {
      const rec = d as unknown as Record<string, unknown>;
      const row: IndexRow = { id: d.id };
      for (const c of TABLES[table]) row[c] = field(d, c) as IndexRow[string];
      if (table === 'products') row.brand = (norm(rec.brand) ?? null) as IndexRow[string];
      return row;
    });
  }
  async dump() {
    return Object.fromEntries(TABLE_NAMES.map((n) => [n, [...this.t(n).values()].map((d) => structuredClone(d))])) as Record<TableName, Doc[]>;
  }
  async restore(data: Partial<Record<TableName, Doc[]>>) {
    for (const n of TABLE_NAMES) {
      this.t(n).clear();
      for (const d of data[n] ?? []) this.t(n).set(d.id, structuredClone(d));
    }
  }
}
