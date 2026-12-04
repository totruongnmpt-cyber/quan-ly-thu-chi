import { createHash } from 'node:crypto';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';

// Kiểm thử đồng bộ giữa "máy tính" và "điện thoại" với một Google Drive giả lập (không gọi Google thật).
const PASSWORD = 'cafe123456';
const CLIENT_ID = '1234567890-test.apps.googleusercontent.com';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

interface FakeFile {
  id: string;
  name: string;
  data: Buffer;
  md5: string;
  modifiedTime: string;
}

class FakeDrive {
  files = new Map<string, FakeFile>();
  n = 0;
  put(name: string, data: Buffer, id = `f${++this.n}`) {
    const f = { id, name, data, md5: createHash('md5').update(data).digest('hex'), modifiedTime: new Date().toISOString() };
    this.files.set(id, f);
    return f;
  }
  byName(name: string) {
    return [...this.files.values()].find((f) => f.name === name);
  }
  json = (f: FakeFile) => ({ id: f.id, name: f.name, md5Checksum: f.md5, modifiedTime: f.modifiedTime });
}

const GIS_FAKE = `window.google = { accounts: { oauth2: {
  initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'fake-token', expires_in: 3600 }), 10) }),
  revoke: (t, cb) => cb && cb(),
} } };`;

async function wire(ctx: BrowserContext, drive: FakeDrive) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS' };
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: GIS_FAKE }));
  await ctx.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const url = new URL(req.url());
    const json = (body: unknown) => route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const m = url.pathname.match(/\/files\/([^/]+)$/);
    if (url.pathname === '/drive/v3/files' && req.method() === 'GET') {
      const q = url.searchParams.get('q') ?? '';
      const eq = q.match(/^name = '(.+)'$/);
      const contains = q.match(/^name contains '(.+)'$/);
      const files = [...drive.files.values()].filter((f) => (eq ? f.name === eq[1] : contains ? f.name.includes(contains[1]) : true));
      return json({ files: files.map(drive.json) });
    }
    if (m && url.pathname.startsWith('/drive/v3/files/') && url.searchParams.get('alt') === 'media') {
      const f = drive.files.get(m[1]);
      return f ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/octet-stream' }, body: f.data }) : route.fulfill({ status: 404, headers: cors });
    }
    if (url.pathname === '/upload/drive/v3/files' && req.method() === 'POST') {
      const body = req.postDataBuffer()!;
      const boundary = (req.headers()['content-type'] ?? '').split('boundary=')[1];
      const text = body.toString('latin1');
      const parts = text.split(`--${boundary}`);
      const metaJson = JSON.parse(Buffer.from(parts[1].split('\r\n\r\n')[1].trim(), 'latin1').toString('utf8'));
      const raw = parts[2].slice(parts[2].indexOf('\r\n\r\n') + 4, -2);
      return json(drive.json(drive.put(metaJson.name, Buffer.from(raw, 'latin1'))));
    }
    if (m && url.pathname.startsWith('/upload/drive/v3/files/') && req.method() === 'PATCH') {
      const old = drive.files.get(m[1])!;
      return json(drive.json(drive.put(old.name, req.postDataBuffer()!, old.id)));
    }
    return route.fulfill({ status: 400, headers: cors, body: 'unexpected ' + req.method() + ' ' + url.pathname });
  });
}

async function setup(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('Ví dụ: Thảo').fill(name);
  const pw = page.locator('input[type=password]');
  await pw.nth(0).fill(PASSWORD);
  await pw.nth(1).fill(PASSWORD);
  await page.locator('input[inputmode=numeric]').fill('2000000');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
}

async function addExpense(page: Page, title: string, amount: string, photo = false) {
  await page.goto('/');
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
  const mobile = await page.getByRole('button', { name: 'Ghi chép nhanh' }).isVisible();
  if (mobile) {
    await page.getByRole('button', { name: 'Ghi chép nhanh' }).click();
    await page.getByRole('button', { name: 'Khoản chi' }).click();
  } else {
    await page.getByRole('button', { name: 'Ghi chép' }).first().click();
  }
  await page.locator('#tx-amount').fill(amount);
  await page.getByRole('dialog').getByRole('button', { name: 'Cà phê & đồ uống', exact: true }).last().click();
  await page.getByPlaceholder('Ví dụ: Latte sáng').fill(title);
  if (photo) {
    await page.locator('input[type=file][multiple]').setInputFiles({ name: 'bien-lai.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('dialog').locator('img[alt="bien-lai.png"]')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu giao dịch')).toBeVisible();
}

async function connect(page: Page) {
  await page.goto('/settings?tab=data');
  await page.getByPlaceholder('xxxxxxxx.apps.googleusercontent.com').fill(CLIENT_ID);
  await page.getByRole('button', { name: 'Kết nối Google Drive' }).click();
  await expect(page.getByText('Trạng thái: đã kết nối')).toBeVisible();
}

const seeTx = (page: Page, title: string) => page.getByText(title).filter({ visible: true }).first();

test('đồng bộ máy tính <-> điện thoại qua Google Drive, có ảnh và xử lý xung đột', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  test.setTimeout(120_000);
  const drive = new FakeDrive();
  const pcCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const phoneCtx = await browser.newContext({ ...devices['Pixel 7'] });
  await wire(pcCtx, drive);
  await wire(phoneCtx, drive);
  const pc = await pcCtx.newPage();
  const phone = await phoneCtx.newPage();
  const errors: string[] = [];
  for (const p of [pc, phone]) p.on('pageerror', (e) => errors.push(e.message));

  // 1. Máy tính: ghi chi có ảnh, kết nối Drive -> đẩy dữ liệu + ảnh lên
  await setup(pc, 'Thảo');
  await addExpense(pc, 'Cà phê máy tính', '45000', true);
  await connect(pc);
  await expect.poll(() => !!drive.byName('mmc-data.db')).toBe(true);
  await expect.poll(() => [...drive.files.values()].filter((f) => f.name.startsWith('att-')).length).toBe(1);

  // 2. Điện thoại mới: thiết lập rồi kết nối -> nhận dữ liệu từ máy tính, xem được ảnh
  await setup(phone, 'Thảo');
  await connect(phone);
  await phone.goto('/transactions');
  await expect(seeTx(phone, 'Cà phê máy tính')).toBeVisible();
  await seeTx(phone, 'Cà phê máy tính').click();
  await expect(phone.getByText('Ảnh chứng từ (1)')).toBeVisible();
  await expect(phone.locator('img[alt="bien-lai.png"]')).toBeVisible();

  // 3. Điện thoại ghi thêm -> tự đẩy lên; máy tính bấm đồng bộ -> thấy giao dịch mới
  const md5Before = drive.byName('mmc-data.db')!.md5;
  await addExpense(phone, 'Trà sữa điện thoại', '30000');
  await expect.poll(() => drive.byName('mmc-data.db')!.md5, { timeout: 15_000 }).not.toBe(md5Before);
  await pc.goto('/transactions');
  await pc.getByRole('button', { name: 'Đồng bộ Google Drive' }).click();
  await expect(seeTx(pc, 'Trà sữa điện thoại')).toBeVisible();

  // 4. Xung đột: điện thoại mất mạng và ghi chi; trong lúc đó máy tính cũng ghi và đẩy lên.
  //    Khi điện thoại có mạng lại -> được hỏi giữ bản nào.
  await phoneCtx.setOffline(true);
  await addExpense(phone, 'Chi trên điện thoại', '20000');
  const md5Pc = drive.byName('mmc-data.db')!.md5;
  await addExpense(pc, 'Chi trên máy tính', '10000');
  await expect.poll(() => drive.byName('mmc-data.db')!.md5, { timeout: 15_000 }).not.toBe(md5Pc);
  await phoneCtx.setOffline(false);
  await expect(phone.getByText('Chọn dữ liệu để giữ')).toBeVisible({ timeout: 15_000 });
  await phone.getByRole('button', { name: 'Giữ bản trên máy này' }).click();
  await expect(phone.getByText('Chọn dữ liệu để giữ')).toBeHidden();
  // Bản trên Drive bị thay được cất lại làm bản sao lưu, không mất
  expect([...drive.files.values()].some((f) => f.name.startsWith('mmc-conflict-'))).toBe(true);
  await pc.getByRole('button', { name: 'Đồng bộ Google Drive' }).click();
  await expect(seeTx(pc, 'Chi trên điện thoại')).toBeVisible();

  expect(errors).toEqual([]);
  await pcCtx.close();
  await phoneCtx.close();
});

test('mở được khi mất mạng (offline)', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  await setup(page, 'Thảo');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Báo cáo tài chính', exact: true })).toBeVisible();
  await context.setOffline(false);
});

test('bản APK Android: đăng nhập Google bằng mã (device flow) và lưu file qua cầu nối', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  const drive = new FakeDrive();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], userAgent: devices['Pixel 7'].userAgent + ' MMCAndroid/1' });
  await wire(ctx, drive);
  // Giả lập cầu nối Java (window.MMCAndroid) của APK
  await ctx.addInitScript(() => {
    const w = window as any;
    w.__saved = [];
    w.__opened = [];
    let polls = 0;
    w.MMCAndroid = {
      openUrl: (u: string) => w.__opened.push(u),
      saveFile: (name: string, mime: string, b64: string) => w.__saved.push({ name, mime, len: b64.length }),
      httpPostAsync: (id: string, url: string, body: string) => {
        const p = new URLSearchParams(body);
        let res: { status: number; body: unknown };
        if (url.endsWith('/device/code')) res = { status: 200, body: { device_code: 'dev-1', user_code: 'ABCD-EFGH', verification_url: 'https://www.google.com/device', expires_in: 1800, interval: 1 } };
        else if (p.get('grant_type')?.endsWith('device_code')) res = ++polls < 2 ? { status: 428, body: { error: 'authorization_pending' } } : { status: 200, body: { access_token: 'fake-token', expires_in: 3600, refresh_token: 'refresh-1' } };
        else if (p.get('grant_type') === 'refresh_token') res = { status: 200, body: { access_token: 'fake-token-2', expires_in: 3600 } };
        else res = { status: 200, body: {} };
        setTimeout(() => w.__mmcHttp(id, JSON.stringify({ status: res.status, body: JSON.stringify(res.body) })), 20);
      },
    };
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, 'Thảo');
  await addExpense(page, 'Chi trên APK', '15000');
  await page.goto('/settings?tab=data');
  await page.getByPlaceholder('xxxxxxxx.apps.googleusercontent.com').fill(CLIENT_ID);
  await page.getByPlaceholder('GOCSPX-...').fill('GOCSPX-test');
  await page.getByRole('button', { name: 'Kết nối Google Drive' }).click();
  await expect(page.getByText('ABCD-EFGH')).toBeVisible();
  await page.getByRole('button', { name: /Mở www.google.com\/device/ }).click();
  await expect(page.getByText('Trạng thái: đã kết nối')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => !!drive.byName('mmc-data.db')).toBe(true);
  expect(await page.evaluate(() => (window as any).__opened)).toEqual(['https://www.google.com/device']);
  // Xuất Excel trên APK đi qua hộp thoại lưu của Android
  await page.getByRole('button', { name: 'Giao dịch (Excel)' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__saved.length)).toBe(1);
  expect(errors).toEqual([]);
  await ctx.close();
});
