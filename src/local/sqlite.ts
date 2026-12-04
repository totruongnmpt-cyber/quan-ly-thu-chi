// Bộ chuyển đổi sql.js -> API giống better-sqlite3 (phần mà các service đang dùng),
// để dùng lại nguyên vẹn toàn bộ nghiệp vụ đã có test ở phía Node.
import type { Database as SqlJsDb, SqlValue } from 'sql.js';
import type { DB } from '../../server/db';

type Params = unknown[];

function norm(v: unknown): SqlValue {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'bigint') return Number(v);
  if (v instanceof Date) return v.toISOString();
  return v as SqlValue;
}

function bindArgs(args: Params): SqlValue[] | Record<string, SqlValue> {
  if (args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !(args[0] instanceof Uint8Array)) {
    const o: Record<string, SqlValue> = {};
    for (const [k, v] of Object.entries(args[0] as Record<string, unknown>)) {
      const n = norm(v);
      o[':' + k] = n;
      o['@' + k] = n;
      o['$' + k] = n;
    }
    return o;
  }
  const flat = args.length === 1 && Array.isArray(args[0]) ? (args[0] as unknown[]) : args;
  return flat.map(norm);
}

export class LocalDb {
  private depth = 0;
  onWrite: () => void = () => undefined;
  constructor(public raw: SqlJsDb) {}

  prepare(sql: string) {
    const raw = this.raw;
    const onWrite = () => this.onWrite();
    const withStmt = <T>(args: Params, fn: (s: ReturnType<SqlJsDb['prepare']>) => T): T => {
      const s = raw.prepare(sql);
      try {
        if (args.length) s.bind(bindArgs(args) as any);
        return fn(s);
      } finally {
        s.free();
      }
    };
    return {
      run(...args: Params) {
        withStmt(args, (s) => {
          s.step();
        });
        const changes = raw.getRowsModified();
        const id = raw.exec('SELECT last_insert_rowid()')[0]?.values[0][0] ?? 0;
        if (changes) onWrite();
        return { changes, lastInsertRowid: Number(id) };
      },
      get(...args: Params) {
        return withStmt(args, (s) => (s.step() ? s.getAsObject() : undefined));
      },
      all(...args: Params) {
        return withStmt(args, (s) => {
          const rows: Record<string, SqlValue>[] = [];
          while (s.step()) rows.push(s.getAsObject());
          return rows;
        });
      },
    };
  }

  exec(sql: string) {
    this.raw.exec(sql);
    this.onWrite();
    return this;
  }

  pragma(source: string, opts?: { simple?: boolean }) {
    const res = this.raw.exec('PRAGMA ' + source)[0];
    if (!res) return opts?.simple ? undefined : [];
    if (opts?.simple) return res.values[0]?.[0];
    return res.values.map((row) => Object.fromEntries(res.columns.map((c, i) => [c, row[i]])));
  }

  transaction<A extends unknown[], R>(fn: (...a: A) => R) {
    return (...a: A): R => {
      const sp = `sp${this.depth}`;
      this.raw.exec(this.depth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
      this.depth++;
      try {
        const r = fn(...a);
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
        this.onWrite();
        return r;
      } catch (e) {
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
        throw e;
      }
    };
  }

  close() {
    this.raw.close();
  }

  asDB() {
    return this as unknown as DB;
  }
}
