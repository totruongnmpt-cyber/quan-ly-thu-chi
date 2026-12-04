import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

/**
 * Tạo service worker (sw.js) để app chạy offline: lưu sẵn mọi file của bản build vào bộ nhớ đệm.
 * Mỗi bản build có tên cache riêng, bản cũ tự dọn khi bản mới kích hoạt.
 */
function offlineServiceWorker(): Plugin {
  return {
    name: 'mmc-offline-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const publicFiles = (fs.readdirSync(path.join(root, 'public'), { recursive: true }) as string[]).map((f) => f.split(path.sep).join('/')).filter((f) => !f.startsWith('_') && f !== 'sw.js' && fs.statSync(path.join(root, 'public', f)).isFile());
      const files = ['/', '/index.html', ...publicFiles.map((f) => '/' + f), ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => '/' + f)];
      // Phiên bản theo nội dung (không chỉ tên file), để mọi bản build mới đều thay được bộ nhớ đệm cũ
      const h = createHash('sha256').update(files.sort().join('|'));
      for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) h.update(name).update(item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : Buffer.from(item.source));
      const version = h.digest('hex').slice(0, 12);
      const sw = fs.readFileSync(path.join(root, 'build/sw-template.js'), 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineServiceWorker()],
  resolve: { alias: { '@': path.resolve(root, 'src') } },
  server: {
    port: 5173,
    host: process.env.VITE_HOST ?? '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1500,
  },
});
