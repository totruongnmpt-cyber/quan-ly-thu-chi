/* Service worker Quản lý thu chi: giúp app mở được khi không có mạng. Không lưu dữ liệu tài chính ở đây. */
const CACHE = 'mmc-app-__VERSION__';
const FILES = __FILES__;

// Chỉ nhận file đúng loại: nếu máy chủ trả trang HTML thay cho file .js/.css (thiếu file khi deploy) thì hủy cài, giữ bản cũ.
async function fetchChecked(url) {
  const res = await fetch(url, { cache: 'reload' });
  if (!res.ok) throw new Error('missing ' + url);
  const html = (res.headers.get('content-type') || '').includes('text/html');
  const wantsHtml = url === '/' || url.endsWith('.html');
  if (html && !wantsHtml) throw new Error('wrong type ' + url);
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      for (const f of FILES) await c.put(f, await fetchChecked(f));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mmc-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase, Google: luôn đi mạng
  if (req.mode === 'navigate') {
    // Mở app: ưu tiên bản mới trên mạng (tối đa 4 giây), mất mạng thì dùng bản trong máy
    event.respondWith(
      Promise.race([fetch(req, { cache: 'no-cache' }), timeout(4000)])
        .then((res) => (res.ok ? res : Promise.reject(new Error('bad'))))
        .catch(() => caches.match('/index.html', { ignoreVary: true }).then((r) => r || fetch(req))),
    );
    return;
  }
  event.respondWith(
    caches.match(req.url, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          const html = (res.headers.get('content-type') || '').includes('text/html');
          if (res.ok && !html && url.pathname.startsWith('/assets/')) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
