import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { config } from '../config.js';
import { Store } from '../store.js';
import { restoreBackup } from '../services/backup.js';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('Cách dùng: npm run restore -- <đường-dẫn-file-sao-lưu.zip|.db>');
  process.exit(1);
}
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ans = process.argv.includes('--yes') ? 'KHOI PHUC' : await rl.question('Toàn bộ dữ liệu hiện tại sẽ bị ghi đè (đã tự sao lưu trước). Gõ KHOI PHUC để tiếp tục: ');
rl.close();
if (ans.trim() !== 'KHOI PHUC') {
  console.log('Đã hủy.');
  process.exit(0);
}
const store = new Store(config.dataDir);
const r = await restoreBackup(store, { buffer: fs.readFileSync(file), originalname: path.basename(file) });
console.log(`Khôi phục thành công. Bản sao lưu dữ liệu cũ: ${r.safety_backup}`);
store.close();
