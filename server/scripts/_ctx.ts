import { config } from '../config.js';
import { Store } from '../store.js';
import { diskFileStore } from '../fileStore.js';

export function openCtx() {
  const store = new Store(config.dataDir);
  const p = store.db.prepare('SELECT id FROM profiles LIMIT 1').get() as { id: number } | undefined;
  if (!p) {
    console.error('Chưa khởi tạo ứng dụng. Hãy mở ứng dụng và hoàn tất bước thiết lập ban đầu trước.');
    process.exit(1);
  }
  return { store, ctx: { db: store.db, userId: p.id, files: diskFileStore(store.dataDir) } };
}
