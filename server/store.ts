import { dbFile } from './config.js';
import { migrate, openDatabase, type DB } from './db.js';

/** Giữ kết nối database hiện tại; cho phép đóng/mở lại khi khôi phục bản sao lưu. */
export class Store {
  db: DB;
  constructor(public dataDir: string, public file = dbFile(dataDir)) {
    this.db = openDatabase(file);
    migrate(this.db);
  }
  reopen() {
    try {
      this.db.close();
    } catch {
      /* ignore */
    }
    this.db = openDatabase(this.file);
    migrate(this.db);
  }
  close() {
    this.db.close();
  }
}
