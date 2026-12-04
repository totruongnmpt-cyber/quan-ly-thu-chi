import { config } from '../config.js';
import { Store } from '../store.js';
import { createBackup } from '../services/backup.js';

const store = new Store(config.dataDir);
const b = await createBackup(store, 'manual');
console.log(`Đã tạo bản sao lưu: ${b.file} (${(b.size / 1024).toFixed(1)} KB)`);
store.close();
