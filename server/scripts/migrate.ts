import { config, dbFile } from '../config.js';
import { migrate, openDatabase } from '../db.js';

const db = openDatabase(dbFile(config.dataDir));
const done = migrate(db);
console.log(done.length ? `Đã chạy migration: ${done.join(', ')}` : 'Database đã ở phiên bản mới nhất.');
console.log(`File database: ${dbFile(config.dataDir)}`);
db.close();
