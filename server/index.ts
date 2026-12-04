import path from 'node:path';
import { createApp } from './app.js';
import { config } from './config.js';
import { Store } from './store.js';
import { autoBackupIfNeeded } from './services/backup.js';
import { cleanupOrphanAttachments } from './services/attachments.js';
import { diskFileStore } from './fileStore.js';

const store = new Store(config.dataDir);
const app = createApp(store, { serveStatic: config.isProd ? path.resolve('dist') : undefined });

function housekeeping() {
  try {
    const p = store.db.prepare('SELECT id FROM profiles LIMIT 1').get() as { id: number } | undefined;
    if (p) cleanupOrphanAttachments({ db: store.db, userId: p.id, files: diskFileStore(store.dataDir) }).catch(() => undefined);
  } catch (e) {
    console.error('[housekeeping]', (e as Error).message);
  }
  autoBackupIfNeeded(store).catch((e) => console.error('[auto-backup]', e.message));
}
housekeeping();
setInterval(housekeeping, 6 * 3600 * 1000).unref();

const server = app.listen(config.port, config.host, () => {
  console.log(`MY MONEY CAFÉ đang chạy tại http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
  console.log(`Dữ liệu lưu tại: ${config.dataDir}`);
  if (config.host === '0.0.0.0') console.log('Lưu ý: đang mở cho các thiết bị trong mạng LAN truy cập (HOST=0.0.0.0).');
});

const shutdown = () => {
  server.close();
  store.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
