import fs from 'node:fs';
import path from 'node:path';
import { attachmentsDir } from './config.js';
import type { FileStore } from './context.js';

/** Lưu tệp đính kèm trên ổ đĩa: DATA_DIR/attachments/<rel>. */
export function diskFileStore(dataDir: string): FileStore {
  const base = path.resolve(attachmentsDir(dataDir));
  const full = (rel: string) => {
    const f = path.resolve(base, rel);
    if (!f.startsWith(base + path.sep)) throw new Error('Đường dẫn tệp không hợp lệ');
    return f;
  };
  return {
    async write(rel, data) {
      const f = full(rel);
      await fs.promises.mkdir(path.dirname(f), { recursive: true });
      await fs.promises.writeFile(f, data, { mode: 0o600 });
    },
    async read(rel) {
      try {
        return new Uint8Array(await fs.promises.readFile(full(rel)));
      } catch {
        return null;
      }
    },
    async remove(rel) {
      await fs.promises.rm(full(rel), { force: true });
    },
  };
}
