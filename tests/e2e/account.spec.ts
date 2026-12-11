import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';

// Kiểm thử đăng nhập tài khoản dùng chung (Firebase giả lập, không gọi Google thật):
// máy tính đẩy dữ liệu lên, điện thoại mới đăng nhập lấy về, máy có sẵn dữ liệu riêng thì được hỏi và không mất gì.
const PASSWORD = 'cafe123456';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const ROOT = 'projects/demo/databases/(default)/documents';

class FakeFirebase {
  users = new Map<string, { uid: string; password: string }>();
  docs = new Map<string, { fields: Record<string, unknown>; updateTime: string }>();
  oob: { requestType: string; email?: string; newEmail?: string; uid?: string }[] = [];
  emailOf = (uid: string) => [...this.users.entries()].find(([, u]) => u.uid === uid)?.[0];
  /** Người dùng bấm link xác nhận đổi email trong thư. */
  confirmEmail(uid: string, newEmail: string) {
    const old = this.emailOf(uid)!;
    this.users.set(newEmail, this.users.get(old)!);
    this.users.delete(old);
  }
  n = 0;
  stamp = () => new Date(Date.now() + ++this.n).toISOString();
  head = (uid: string) => this.docs.get(`${ROOT}/users/${uid}/sync/head`);
}

async function wire(ctx: BrowserContext, fb: FakeFirebase) {
  await ctx.addInitScript(() => {
    (window as unknown as { __MMC_FIREBASE__: unknown }).__MMC_FIREBASE__ = { apiKey: 'test-key', projectId: 'demo' };
  });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS' };
  const reply = (status: number, body: unknown) => ({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const tokenOf = (uid: string) => 'tok-' + uid;
  await ctx.route('https://identitytoolkit.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const b = req.postDataJSON() as { email: string; password: string; requestType?: string; idToken?: string; newEmail?: string };
    const path = new URL(req.url()).pathname;
    if (path.endsWith('accounts:sendOobCode')) {
      fb.oob.push({ requestType: b.requestType!, email: b.email, newEmail: b.newEmail, uid: b.idToken?.replace('tok-', '') });
      return route.fulfill(reply(200, { email: b.email ?? b.newEmail }));
    }
    if (path.endsWith('accounts:lookup')) return route.fulfill(reply(200, { users: [{ email: fb.emailOf(b.idToken!.replace('tok-', '')) }] }));
    if (path.endsWith('accounts:signUp')) {
      if (fb.users.has(b.email)) return route.fulfill(reply(400, { error: { message: 'EMAIL_EXISTS' } }));
      fb.users.set(b.email, { uid: 'u' + (fb.users.size + 1), password: b.password });
    } else if (path.endsWith('accounts:signInWithPassword')) {
      const u = fb.users.get(b.email);
      if (!u || u.password !== b.password) return route.fulfill(reply(400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }));
    } else return route.fulfill(reply(400, { error: { message: 'UNEXPECTED' } }));
    const u = fb.users.get(b.email)!;
    return route.fulfill(reply(200, { idToken: tokenOf(u.uid), refreshToken: 'rt-' + u.uid, localId: u.uid, email: b.email, expiresIn: '3600' }));
  });
  await ctx.route('https://securetoken.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const uid = new URLSearchParams(req.postData() ?? '').get('refresh_token')!.slice(3);
    return route.fulfill(reply(200, { id_token: tokenOf(uid), refresh_token: 'rt-' + uid, expires_in: '3600', user_id: uid }));
  });
  await ctx.route('https://firestore.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const uid = (req.headers()['authorization'] ?? '').replace('Bearer tok-', '');
    const admin = [...fb.users.entries()].some(([email, u]) => u.uid === uid && email === 'admin@quanlythuchi.app');
    const own = (name: string) => name.startsWith(`${ROOT}/users/${uid}/`);
    const canRead = (name: string) => own(name) || (admin && name.startsWith(`${ROOT}/users/`));
    const path = decodeURIComponent(new URL(req.url()).pathname).replace(/^\/v1\//, '');
    // Bảng tên đăng nhập -> email khôi phục, theo docs/firestore.rules
    if (path.startsWith(`${ROOT}/logins/`)) {
      const name = path.slice(`${ROOT}/logins/`.length);
      const cur = fb.docs.get(path);
      if (req.method() === 'GET') return route.fulfill(cur ? reply(200, { name: path, fields: cur.fields, updateTime: cur.updateTime }) : reply(404, { error: { status: 'NOT_FOUND' } }));
      if (req.method() === 'PATCH') {
        const { fields } = req.postDataJSON() as { fields: { uid: { stringValue: string } } };
        const ok = fields.uid.stringValue === uid && (cur ? (cur.fields.uid as { stringValue: string }).stringValue === uid : fb.emailOf(uid) === `${name}@quanlythuchi.app`);
        if (!ok) return route.fulfill(reply(403, { error: { status: 'PERMISSION_DENIED' } }));
        fb.docs.set(path, { fields, updateTime: fb.stamp() });
        return route.fulfill(reply(200, { name: path, fields }));
      }
    }
    if (req.method() === 'GET') {
      if (!own(path)) return route.fulfill(reply(403, { error: { status: 'PERMISSION_DENIED' } }));
      const d = fb.docs.get(path);
      return route.fulfill(d ? reply(200, { name: path, fields: d.fields, updateTime: d.updateTime }) : reply(404, { error: { status: 'NOT_FOUND' } }));
    }
    if (path === `${ROOT}:batchGet`) {
      const { documents } = req.postDataJSON() as { documents: string[] };
      if (!documents.every(canRead)) return route.fulfill(reply(403, { error: { status: 'PERMISSION_DENIED' } }));
      return route.fulfill(reply(200, documents.map((n) => (fb.docs.has(n) ? { found: { name: n, ...fb.docs.get(n) } } : { missing: n }))));
    }
    if (path === `${ROOT}:commit`) {
      const { writes } = req.postDataJSON() as { writes: { update?: { name: string; fields: Record<string, unknown> }; updateMask?: { fieldPaths: string[] }; delete?: string; currentDocument?: { exists?: boolean; updateTime?: string } }[] };
      for (const w of writes) {
        const name = w.update?.name ?? w.delete!;
        if (!own(name)) return route.fulfill(reply(403, { error: { status: 'PERMISSION_DENIED' } }));
        const cur = fb.docs.get(name);
        if (w.currentDocument?.exists === false && cur) return route.fulfill(reply(409, { error: { status: 'ALREADY_EXISTS' } }));
        if (w.currentDocument?.updateTime && cur?.updateTime !== w.currentDocument.updateTime) return route.fulfill(reply(400, { error: { status: 'FAILED_PRECONDITION' } }));
      }
      for (const w of writes) {
        if (w.update) fb.docs.set(w.update.name, { fields: w.updateMask ? { ...fb.docs.get(w.update.name)?.fields, ...w.update.fields } : w.update.fields, updateTime: fb.stamp() });
        else fb.docs.delete(w.delete!);
      }
      return route.fulfill(reply(200, { writeResults: [] }));
    }
    if (path === `${ROOT}:runQuery`) {
      // Quy tắc giả lập: chỉ admin@quanlythuchi.app được liệt kê mọi tài khoản
      if (!admin) return route.fulfill(reply(403, { error: { status: 'PERMISSION_DENIED' } }));
      const rows = [...fb.docs.entries()].filter(([n]) => n.endsWith('/sync/head')).map(([n, d]) => ({ document: { name: n, fields: d.fields, updateTime: d.updateTime } }));
      return route.fulfill(reply(200, rows));
    }
    return route.fulfill(reply(400, { error: { message: 'unexpected ' + path } }));
  });
}

async function setup(page: Page, name: string) {
  await page.goto('/');
  await page.getByPlaceholder('Ví dụ: Thảo').fill(name);
  const pw = page.locator('input[type=password]');
  await pw.nth(0).fill(PASSWORD);
  await pw.nth(1).fill(PASSWORD);
  await page.locator('input[data-money]').fill('2000000');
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

async function loginInSettings(page: Page, create: boolean, login = 'thao') {
  await page.goto('/settings?tab=data');
  if (create) await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByPlaceholder('ví dụ: thao').fill(login);
  await page.locator('input[autocomplete=new-password], input[autocomplete=current-password]').nth(0).fill(PASSWORD);
  if (create) await page.locator('input[autocomplete=new-password]').nth(1).fill(PASSWORD);
  await page.getByRole('button', { name: create ? 'Tạo tài khoản và đồng bộ' : 'Đăng nhập và đồng bộ' }).click();
}

const seeTx = (page: Page, title: string) => page.getByText(title).filter({ visible: true }).first();

test('tài khoản dùng chung: không mất dữ liệu khi nối tài khoản, máy mới đăng nhập lấy dữ liệu, có xung đột thì hỏi', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  test.setTimeout(150_000);
  const fb = new FakeFirebase();
  const pcCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const phoneCtx = await browser.newContext({ ...devices['Pixel 7'] });
  const otherCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  for (const c of [pcCtx, phoneCtx, otherCtx]) await wire(c, fb);
  const pc = await pcCtx.newPage();
  const phone = await phoneCtx.newPage();
  const other = await otherCtx.newPage();
  const errors: string[] = [];
  for (const p of [pc, phone, other]) p.on('pageerror', (e) => errors.push(e.message));

  // 1. Máy tính đang có dữ liệu -> tạo tài khoản: tự sao lưu trước, đẩy dữ liệu + ảnh lên
  await setup(pc, 'Thảo');
  await addExpense(pc, 'Cà phê máy tính', '45000', true);
  await loginInSettings(pc, true);
  await expect(pc.getByText('Đang dùng tài khoản')).toBeVisible();
  await expect(pc.getByText('đã đồng bộ', { exact: true })).toBeVisible();
  expect(fb.head('u1')).toBeTruthy();
  expect([...fb.docs.keys()].some((k) => k.includes('/files/'))).toBe(true);
  await expect(pc.getByText('Trước khi nối tài khoản').first()).toBeVisible();

  // 2. Điện thoại mới: "Đã có tài khoản?" -> đăng nhập -> nhận dữ liệu, tự mở khóa bằng cùng mật khẩu, xem được ảnh
  await phone.goto('/');
  await phone.getByRole('button', { name: 'Đã có tài khoản? Đăng nhập' }).click();
  await phone.getByPlaceholder('ví dụ: thao').fill('thao');
  await phone.locator('input[type=password]').fill(PASSWORD);
  await phone.getByRole('button', { name: 'Đăng nhập và đồng bộ' }).click();
  await expect(phone.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
  await phone.goto('/transactions');
  await seeTx(phone, 'Cà phê máy tính').click();
  await expect(phone.locator('img[alt="bien-lai.png"]')).toBeVisible();

  // 3. Điện thoại ghi thêm -> tự đẩy lên; máy tính bấm đồng bộ -> thấy
  const v1 = JSON.stringify(fb.head('u1')!.fields);
  await addExpense(phone, 'Trà sữa điện thoại', '30000');
  await expect.poll(() => JSON.stringify(fb.head('u1')!.fields), { timeout: 15_000 }).not.toBe(v1);
  await pc.goto('/transactions');
  await pc.getByRole('button', { name: 'Đồng bộ tài khoản' }).click();
  await expect(seeTx(pc, 'Trà sữa điện thoại')).toBeVisible();

  // 4. Máy thứ ba đã có dữ liệu riêng -> đăng nhập: app hỏi, không tự ghi đè
  await setup(other, 'Thảo');
  await addExpense(other, 'Bánh mì máy cũ', '20000');
  const before = JSON.stringify(fb.head('u1')!.fields);
  await loginInSettings(other, false);
  await expect(other.getByText('Chọn dữ liệu để giữ')).toBeVisible();
  expect(JSON.stringify(fb.head('u1')!.fields)).toBe(before); // tài khoản chưa bị đổi
  await other.getByRole('button', { name: 'Dùng bản trên tài khoản' }).click();
  await expect(other.getByText('Chọn dữ liệu để giữ')).toBeHidden();
  await other.goto('/transactions');
  await expect(seeTx(other, 'Trà sữa điện thoại')).toBeVisible();

  // 5. Dữ liệu cũ của máy thứ ba vẫn khôi phục được từ bản sao lưu tự động
  await other.goto('/settings?tab=data');
  const row = other.locator('li', { hasText: 'Trước khi nối tài khoản' }).first();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Khôi phục' }).click();
  await other.getByRole('dialog').locator('input').last().fill('KHOI PHUC');
  await other.getByRole('dialog').getByRole('button', { name: 'Khôi phục' }).click();
  await expect(other.getByText(/Khôi phục thành công/)).toBeVisible();
  // Đang dùng tài khoản: app không tự đè bản vừa khôi phục lên tài khoản mà hỏi lại
  const head2 = JSON.stringify(fb.head('u1')!.fields);
  await expect(other.getByText('Chọn dữ liệu để giữ')).toBeVisible({ timeout: 15_000 });
  expect(JSON.stringify(fb.head('u1')!.fields)).toBe(head2);
  await other.getByRole('button', { name: 'Giữ bản trên máy này' }).click();
  await expect(other.getByText('Chọn dữ liệu để giữ')).toBeHidden();
  await expect.poll(() => JSON.stringify(fb.head('u1')!.fields)).not.toBe(head2);
  await other.goto('/transactions');
  await expect(seeTx(other, 'Bánh mì máy cũ')).toBeVisible();
  // Bản trên tài khoản vừa bị thay vẫn được cất lại trên máy này
  await other.goto('/settings?tab=data');
  await expect(other.getByText('Bản trên tài khoản (đã thay)').first()).toBeVisible();

  // 6. Sai mật khẩu -> báo lỗi, không đổi gì
  await pc.goto('/settings?tab=data');
  await pc.getByRole('button', { name: 'Đăng xuất' }).first().click();
  await pc.getByRole('dialog').getByRole('button', { name: 'Đăng xuất' }).click();
  await pc.getByPlaceholder('ví dụ: thao').fill('thao');
  await pc.locator('input[autocomplete=current-password]').fill('sai-mat-khau');
  await pc.getByRole('button', { name: 'Đăng nhập và đồng bộ' }).click();
  await expect(pc.getByText('Sai tên đăng nhập hoặc mật khẩu')).toBeVisible();

  expect(errors).toEqual([]);
  for (const c of [pcCtx, phoneCtx, otherCtx]) await c.close();
});

test('trang Quản trị: admin xem danh sách và giao dịch của người dùng, người thường bị từ chối', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  test.setTimeout(120_000);
  const fb = new FakeFirebase();
  const userCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adminCtx = await browser.newContext({ ...devices['Pixel 7'] });
  for (const c of [userCtx, adminCtx]) await wire(c, fb);
  const user = await userCtx.newPage();
  const admin = await adminCtx.newPage();
  const errors: string[] = [];
  for (const p of [user, admin]) p.on('pageerror', (e) => errors.push(e.message));

  await setup(user, 'Thảo Tạ');
  await addExpense(user, 'Phở bò sáng', '55000');
  await loginInSettings(user, true);
  await expect(user.getByText('đã đồng bộ', { exact: true })).toBeVisible();
  expect(fb.head('u1')!.fields.login).toEqual({ stringValue: 'thao' });
  // người thường: không thấy nút Quản trị, mở thẳng đường dẫn thì như trang không tồn tại
  await expect(user.getByRole('link', { name: 'Quản trị (admin)' })).toHaveCount(0);
  await user.goto('/admin');
  await expect(user.getByText('Không tìm thấy trang')).toBeVisible();
  await expect(user.getByText('Phở bò sáng')).toHaveCount(0);

  await setup(admin, 'Quản trị');
  await loginInSettings(admin, true, 'admin');
  await expect(admin.getByText('đã đồng bộ', { exact: true })).toBeVisible();
  await admin.getByRole('link', { name: 'Quản trị (admin)' }).click();
  await expect(admin.getByText('Thảo Tạ')).toBeVisible();
  await admin.getByText('Thảo Tạ').click();
  await expect(admin.getByText('Phở bò sáng')).toBeVisible();
  await expect(admin.getByText('−55.000').first()).toBeVisible();
  expect(errors).toEqual([]);
  await userCtx.close();
  await adminCtx.close();
});

test('đổi tài khoản trên cùng máy: dữ liệu mỗi tài khoản giữ riêng, không trộn, quay lại thì còn nguyên', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  test.setTimeout(120_000);
  const fb = new FakeFirebase();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await wire(ctx, fb);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Máy đang dùng tài khoản "thao" có dữ liệu
  await setup(page, 'Thảo');
  await addExpense(page, 'Bún chả của Thảo', '40000');
  await loginInSettings(page, true, 'thao');
  await expect(page.getByText('đã đồng bộ', { exact: true })).toBeVisible();
  const thaoHead = JSON.stringify(fb.head('u1')!.fields);

  // Đổi sang tài khoản mới "quantri": máy bắt đầu trống, không đưa dữ liệu của Thảo lên
  await page.getByRole('button', { name: 'Đổi tài khoản' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đổi tài khoản' }).click();
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByPlaceholder('ví dụ: thao').fill('quantri');
  await expect(page.getByText(/đang giữ dữ liệu của tài khoản/)).toBeVisible();
  await page.locator('input[autocomplete=new-password]').nth(0).fill(PASSWORD);
  await page.locator('input[autocomplete=new-password]').nth(1).fill(PASSWORD);
  await page.getByRole('button', { name: 'Tạo tài khoản và đồng bộ' }).click();
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeVisible();
  expect(fb.head('u2')).toBeFalsy();
  expect(JSON.stringify(fb.head('u1')!.fields)).toBe(thaoHead);
  await page.getByPlaceholder('Ví dụ: Thảo').fill('Quản trị');
  const pw = page.locator('input[type=password]');
  await pw.nth(0).fill(PASSWORD);
  await pw.nth(1).fill(PASSWORD);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByText('Xin chào, Quản trị')).toBeVisible();
  await expect.poll(() => !!fb.head('u2'), { timeout: 15_000 }).toBe(true);
  await page.goto('/transactions');
  await expect(page.getByText('Bún chả của Thảo')).toHaveCount(0);

  // Khóa app rồi vào lại tài khoản "thao" từ màn hình khóa: dữ liệu của Thảo quay lại, của quản trị được cất riêng
  await page.getByRole('button', { name: 'Khóa ứng dụng' }).first().click();
  await page.getByRole('button', { name: 'Đăng nhập tài khoản khác' }).click();
  await page.getByPlaceholder('ví dụ: thao').fill('thao');
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập và đồng bộ' }).click();
  await expect(page.getByText('Xin chào, Thảo')).toBeVisible();
  await page.goto('/transactions');
  await expect(page.getByText('Bún chả của Thảo').filter({ visible: true }).first()).toBeVisible();
  expect(JSON.stringify(fb.head('u1')!.fields)).toBe(thaoHead);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('quên mật khẩu: gắn email khôi phục, vẫn đăng nhập bằng tên cũ, gửi thư đặt lại mật khẩu, dữ liệu giữ nguyên', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Chạy một lần là đủ');
  test.setTimeout(120_000);
  const fb = new FakeFirebase();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await wire(ctx, fb);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, 'Thảo');
  await addExpense(page, 'Phở của Thảo', '45000');
  await loginInSettings(page, true, 'thao');
  await expect.poll(() => !!fb.head('u1'), { timeout: 15_000 }).toBe(true);

  // Chưa gắn email: bấm Quên mật khẩu thì báo rõ, không gửi gì
  const phoneCtx = await browser.newContext({ ...devices['Pixel 7'] });
  await wire(phoneCtx, fb);
  const phone = await phoneCtx.newPage();
  await setup(phone, 'Thảo');
  await phone.goto('/settings?tab=data');
  await phone.getByPlaceholder('ví dụ: thao').fill('thao');
  await phone.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await expect(phone.getByText(/chưa gắn email khôi phục/)).toBeVisible();
  expect(fb.oob).toHaveLength(0);

  // Gắn email khôi phục trong Cài đặt
  await page.goto('/settings?tab=data');
  const box = page.getByTestId('recovery-email');
  await expect(box.getByText('Chưa gắn email')).toBeVisible();
  await box.getByRole('button', { name: 'Gắn email khôi phục' }).click();
  await box.getByPlaceholder('ten@gmail.com').fill('Thao.Ta@Gmail.com');
  await box.getByRole('button', { name: 'Gửi thư xác nhận' }).click();
  await expect(box.getByText(/Đã gửi thư xác nhận tới/)).toBeVisible();
  expect(fb.oob.at(-1)).toMatchObject({ requestType: 'VERIFY_AND_CHANGE_EMAIL', newEmail: 'thao.ta@gmail.com', uid: 'u1' });
  expect(fb.docs.get(`${ROOT}/logins/thao`)?.fields).toMatchObject({ uid: { stringValue: 'u1' }, email: { stringValue: 'thao.ta@gmail.com' } });

  // Chưa bấm link: đăng nhập bằng tên cũ vẫn được (rơi về email cũ)
  await phone.locator('input[autocomplete=current-password]').fill(PASSWORD);
  await phone.getByRole('button', { name: 'Đăng nhập và đồng bộ' }).click();
  await expect(phone.getByText(/Đã đăng nhập/).first()).toBeVisible();
  await phone.getByRole('button', { name: 'Đăng xuất' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Đăng xuất' }).click();

  // Bấm link xác nhận: email tài khoản đổi, UID giữ nguyên
  fb.confirmEmail('u1', 'thao.ta@gmail.com');
  await box.getByRole('button', { name: 'Tôi đã bấm link' }).click();
  await expect(box.getByText('thao.ta@gmail.com')).toBeVisible();
  await expect(box.getByText('Chưa gắn email')).toHaveCount(0);

  // Quên mật khẩu bằng tên đăng nhập: thư gửi tới email khôi phục, hiện email đã che bớt
  await phone.getByPlaceholder('ví dụ: thao').fill('thao');
  await phone.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await expect(phone.getByText(/Đã gửi thư đặt lại mật khẩu tới t\*\*\*a@gmail.com/)).toBeVisible();
  expect(fb.oob.at(-1)).toMatchObject({ requestType: 'PASSWORD_RESET', email: 'thao.ta@gmail.com' });

  // Đặt mật khẩu mới qua link, rồi đăng nhập bằng tên đăng nhập cũ + mật khẩu mới: dữ liệu vẫn còn
  fb.users.get('thao.ta@gmail.com')!.password = 'matkhaumoi99';
  await phone.locator('input[autocomplete=current-password]').fill('matkhaumoi99');
  await phone.getByRole('button', { name: 'Đăng nhập và đồng bộ' }).click();
  await expect(phone.getByText(/Đã đăng nhập/).first()).toBeVisible();
  await expect(phone.getByText(/Đang dùng tài khoản/)).toContainText('thao');
  await phone.goto('/transactions');
  await expect(phone.getByText('Phở của Thảo').filter({ visible: true }).first()).toBeVisible();

  // Không ai tạo được tài khoản mới trùng tên "thao"
  const other = await (await browser.newContext()).newPage();
  await wire(other.context(), fb);
  await setup(other, 'Kẻ lạ');
  await loginInSettings(other, true, 'thao');
  await expect(other.getByText(/Tên đăng nhập này đã có người dùng/)).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
  await phoneCtx.close();
});
