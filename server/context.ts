import type { DB } from './db.js';

/** Kho tệp đính kèm, tách khỏi nền tảng: Node dùng ổ đĩa, trình duyệt dùng IndexedDB. */
export interface FileStore {
  write(rel: string, data: Uint8Array): Promise<void>;
  read(rel: string): Promise<Uint8Array | null>;
  remove(rel: string): Promise<void>;
}

export interface Ctx {
  db: DB;
  userId: number;
  files: FileStore;
}
