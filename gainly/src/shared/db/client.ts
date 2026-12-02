import * as SQLite from 'expo-sqlite';
import { assertIndexed } from './memoryStore';
import { norm, setStoreOpener, TABLE_NAMES, TABLES, type Doc, type Query, type Store, type TableName } from './store';

type Row = { id: string; data: string };
const q = (s: string) => `"${s}"`;

/** SQLite-хранилище: id + индексные колонки + весь документ в JSON. */
export class SqliteStore implements Store {
  private constructor(private readonly db: SQLite.SQLiteDatabase) {}

  static async open(name = 'gainly.db'): Promise<SqliteStore> {
    const db = await SQLite.openDatabaseAsync(name);
    await db.execAsync('PRAGMA journal_mode = WAL;');
    for (const t of TABLE_NAMES) {
      const cols = TABLES[t].map((c) => `, ${q(c)}`).join('');
      await db.execAsync(`CREATE TABLE IF NOT EXISTS ${q(t)} (id TEXT PRIMARY KEY NOT NULL${cols}, data TEXT NOT NULL);`);
      for (const c of TABLES[t]) await db.execAsync(`CREATE INDEX IF NOT EXISTS ${q(`${t}_${c}`)} ON ${q(t)} (${q(c)});`);
    }
    return new SqliteStore(db);
  }

  private insert<T extends Doc>(table: TableName, doc: T) {
    const cols: readonly string[] = TABLES[table];
    const names = ['id', ...cols, 'data'].map(q).join(', ');
    const marks = ['id', ...cols, 'data'].map(() => '?').join(', ');
    const rec = doc as unknown as Record<string, unknown>;
    const values = [doc.id, ...cols.map((c) => norm(rec[c]) as string | number | null), JSON.stringify(doc)];
    return this.db.runAsync(`INSERT OR REPLACE INTO ${q(table)} (${names}) VALUES (${marks})`, values);
  }

  async put<T extends Doc>(table: TableName, doc: T) {
    await this.insert(table, doc);
  }
  async putMany<T extends Doc>(table: TableName, docs: T[]) {
    await this.db.withTransactionAsync(async () => {
      for (const d of docs) await this.insert(table, d);
    });
  }
  async get<T extends Doc>(table: TableName, id: string) {
    const row = await this.db.getFirstAsync<Row>(`SELECT id, data FROM ${q(table)} WHERE id = ?`, [id]);
    return row ? (JSON.parse(row.data) as T) : undefined;
  }
  async remove(table: TableName, id: string) {
    await this.db.runAsync(`DELETE FROM ${q(table)} WHERE id = ?`, [id]);
  }

  async query<T extends Doc>(table: TableName, query: Query = {}) {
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
    return rows.map((r) => JSON.parse(r.data) as T);
  }

  async count(table: TableName) {
    const r = await this.db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${q(table)}`);
    return r?.n ?? 0;
  }
  async dump() {
    const out = {} as Record<TableName, Doc[]>;
    for (const t of TABLE_NAMES) out[t] = await this.query(t);
    return out;
  }
  async restore(data: Partial<Record<TableName, Doc[]>>) {
    await this.db.withTransactionAsync(async () => {
      for (const t of TABLE_NAMES) {
        await this.db.runAsync(`DELETE FROM ${q(t)}`);
        for (const d of data[t] ?? []) await this.insert(t, d);
      }
    });
  }
}

/** Приложение открывает SQLite при первом обращении к хранилищу. */
export function installSqlite() {
  setStoreOpener(() => SqliteStore.open());
}
