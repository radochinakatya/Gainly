import * as SQLite from 'expo-sqlite';
import { assertIndexed } from './memoryStore';
import { norm, searchText, setStoreOpener, TABLE_NAMES, TABLES, type Doc, type IndexRow, type Query, type Store, type TableName } from './store';

type Row = { id: string; data: string };
const q = (s: string) => `"${s}"`;
const SCHEMA_VERSION = 2;

const parseDoc = <T>(raw: string): T | undefined => {
  try {
    return JSON.parse(raw) as T;
  } catch (e) {
    console.warn('битая запись в базе', e);
    return undefined;
  }
};

const indexValue = (table: TableName, col: string, rec: Record<string, unknown>) => {
  if (table === 'products' && col === 'search') return searchText(rec.name, rec.brand);
  return norm(rec[col]) as string | number | null;
};

/** Одна очередь на соединение: на Android параллельные запросы к одному handle ломают expo-sqlite. */
class SerialQueue {
  private tail: Promise<void> = Promise.resolve();
  run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.tail.then(fn, fn);
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

/** SQLite-хранилище: id + индексные колонки + весь документ в JSON. */
export class SqliteStore implements Store {
  private readonly queue = new SerialQueue();
  private constructor(private readonly db: SQLite.SQLiteDatabase) {}

  private enqueue<T>(fn: () => Promise<T>) {
    return this.queue.run(fn);
  }

  static async open(name = 'gainly.db'): Promise<SqliteStore> {
    await snapshotDatabase(name);
    const db = await SQLite.openDatabaseAsync(name);
    await db.execAsync('PRAGMA journal_mode = WAL;');
    try {
      await migrate(db);
    } catch (e) {
      await db.closeAsync().catch(() => undefined);
      await restoreDatabaseSnapshot(name);
      throw e;
    }
    return new SqliteStore(db);
  }

  private insert<T extends Doc>(table: TableName, doc: T) {
    const cols: readonly string[] = TABLES[table];
    const names = ['id', ...cols, 'data'].map(q).join(', ');
    const marks = ['id', ...cols, 'data'].map(() => '?').join(', ');
    const rec = doc as unknown as Record<string, unknown>;
    const values = [doc.id, ...cols.map((c) => indexValue(table, c, rec)), JSON.stringify(doc)];
    return this.db.runAsync(`INSERT OR REPLACE INTO ${q(table)} (${names}) VALUES (${marks})`, values);
  }

  async put<T extends Doc>(table: TableName, doc: T) {
    await this.enqueue(() => this.insert(table, doc));
  }
  async putMany<T extends Doc>(table: TableName, docs: T[]) {
    await this.enqueue(() =>
      this.db.withTransactionAsync(async () => {
        for (const d of docs) await this.insert(table, d);
      }),
    );
  }
  async get<T extends Doc>(table: TableName, id: string) {
    return this.enqueue(() => this.getUnlocked<T>(table, id));
  }
  private async getUnlocked<T extends Doc>(table: TableName, id: string) {
    const row = await this.db.getFirstAsync<Row>(`SELECT id, data FROM ${q(table)} WHERE id = ?`, [id]);
    return row ? parseDoc<T>(row.data) : undefined;
  }
  async getMany<T extends Doc>(table: TableName, ids: string[]) {
    return this.enqueue(() => this.getManyUnlocked<T>(table, ids));
  }
  private async getManyUnlocked<T extends Doc>(table: TableName, ids: string[]) {
    if (!ids.length) return [];
    // SQLite ограничивает число переменных, поэтому читаем пачками.
    const found = new Map<string, T>();
    for (let i = 0; i < ids.length; i += 400) {
      const part = ids.slice(i, i + 400);
      const marks = part.map(() => '?').join(', ');
      const rows = await this.db.getAllAsync<Row>(`SELECT id, data FROM ${q(table)} WHERE id IN (${marks})`, part);
      for (const row of rows) {
        const doc = parseDoc<T>(row.data);
        if (doc) found.set(row.id, doc);
      }
    }
    return ids.map((id) => found.get(id)).filter((d): d is T => d != null);
  }
  async remove(table: TableName, id: string) {
    await this.enqueue(() => this.db.runAsync(`DELETE FROM ${q(table)} WHERE id = ?`, [id]));
  }

  async query<T extends Doc>(table: TableName, query: Query = {}) {
    return this.enqueue(() => this.queryUnlocked<T>(table, query));
  }
  private async queryUnlocked<T extends Doc>(table: TableName, query: Query = {}) {
    assertIndexed(table, query);
    const where: string[] = [];
    const args: (string | number)[] = [];
    for (const [k, v] of Object.entries(query.eq ?? {})) {
      const n = norm(v);
      if (n === null) where.push(`${q(k)} IS NULL`);
      else {
        where.push(`${q(k)} = ?`);
        args.push(n as string | number);
      }
    }
    for (const [k, v] of Object.entries(query.gte ?? {})) {
      where.push(`${q(k)} >= ?`);
      args.push(v);
    }
    for (const [k, v] of Object.entries(query.lte ?? {})) {
      where.push(`${q(k)} <= ?`);
      args.push(v);
    }
    const sql =
      `SELECT id, data FROM ${q(table)}` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      (query.orderBy ? ` ORDER BY ${q(query.orderBy)} IS NULL, ${q(query.orderBy)} ${query.desc ? 'DESC' : 'ASC'}` : '') +
      (query.limit ? ` LIMIT ${Math.floor(query.limit)}` : '');
    const rows = await this.db.getAllAsync<Row>(sql, args);
    return rows.map((r) => parseDoc<T>(r.data)).filter((d): d is T => d != null);
  }

  async count(table: TableName) {
    return this.enqueue(async () => {
      const r = await this.db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${q(table)}`);
      return r?.n ?? 0;
    });
  }
  async listIndex(table: TableName) {
    return this.enqueue(() => {
      const cols = TABLES[table];
      const sql = `SELECT id${cols.map((c) => `, ${q(c)}`).join('')} FROM ${q(table)}`;
      return this.db.getAllAsync<IndexRow>(sql);
    });
  }
  async dump() {
    return this.enqueue(async () => {
      const out = {} as Record<TableName, Doc[]>;
      for (const t of TABLE_NAMES) out[t] = await this.queryUnlocked(t);
      return out;
    });
  }
  async restore(data: Partial<Record<TableName, Doc[]>>) {
    await this.enqueue(() =>
      this.db.withTransactionAsync(async () => {
        for (const t of TABLE_NAMES) {
          await this.db.runAsync(`DELETE FROM ${q(t)}`);
          for (const d of data[t] ?? []) await this.insert(t, d);
        }
      }),
    );
  }
}

async function tableColumns(db: SQLite.SQLiteDatabase, table: string) {
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${q(table)})`);
  return new Set(rows.map((r) => r.name));
}

/** Копия файла базы до миграции: если схема не применилась, данные можно вернуть. */
async function snapshotDatabase(name: string) {
  try {
    const src = await SQLite.openDatabaseAsync(name);
    const dest = await SQLite.openDatabaseAsync(`${name}.pre-migrate`);
    await SQLite.backupDatabaseAsync({ sourceDatabase: src, destDatabase: dest });
    await src.closeAsync();
    await dest.closeAsync();
  } catch {
    /* первый запуск или среда без файлов базы */
  }
}

async function restoreDatabaseSnapshot(name: string) {
  try {
    const bak = await SQLite.openDatabaseAsync(`${name}.pre-migrate`);
    const dest = await SQLite.openDatabaseAsync(name);
    await SQLite.backupDatabaseAsync({ sourceDatabase: bak, destDatabase: dest });
    await bak.closeAsync();
    await dest.closeAsync();
  } catch {
    /* снимка нет */
  }
}

async function migrate(db: SQLite.SQLiteDatabase) {
  for (const t of TABLE_NAMES) {
    const cols = TABLES[t].map((c) => `, ${q(c)}`).join('');
    await db.execAsync(`CREATE TABLE IF NOT EXISTS ${q(t)} (id TEXT PRIMARY KEY NOT NULL${cols}, data TEXT NOT NULL);`);
  }
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = versionRow?.user_version ?? 0;
  if (version < 1) version = 1;

  const productCols = await tableColumns(db, 'products');
  if (!productCols.has('brand')) await db.execAsync('ALTER TABLE products ADD COLUMN brand TEXT');
  if (!productCols.has('search')) await db.execAsync('ALTER TABLE products ADD COLUMN search TEXT');
  if (version < 2 || !productCols.has('search')) {
    const rows = await db.getAllAsync<Row>('SELECT id, data FROM products');
    for (const row of rows) {
      const doc = parseDoc<Record<string, unknown>>(row.data);
      if (!doc) continue;
      await db.runAsync('UPDATE products SET brand = ?, search = ? WHERE id = ?', [norm(doc.brand) as string | null, searchText(doc.name, doc.brand), row.id]);
    }
  }

  for (const t of TABLE_NAMES) {
    for (const c of TABLES[t]) await db.execAsync(`CREATE INDEX IF NOT EXISTS ${q(`${t}_${c}`)} ON ${q(t)} (${q(c)});`);
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

/** Приложение открывает SQLite при первом обращении к хранилищу. */
export function installSqlite() {
  setStoreOpener(() => SqliteStore.open());
}
