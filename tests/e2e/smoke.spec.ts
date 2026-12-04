import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'cafe123456';

async function enter(page: Page) {
  await page.goto('/');
  const setup = page.getByRole('button', { name: 'Bắt đầu' });
  const unlock = page.getByRole('button', { name: 'Mở khóa' });
  await expect(setup.or(unlock).or(page.getByText('Tổng tài sản tiền hiện tại'))).toBeVisible();
  if (await setup.isVisible()) {
    await page.getByPlaceholder('Ví dụ: Thảo').fill('Thảo');
    const pw = page.locator('input[type=password]');
    await pw.nth(0).fill(PASSWORD);
    await pw.nth(1).fill(PASSWORD);
    await page.locator('input[inputmode=numeric]').fill('2000000');
    await setup.click();
  } else if (await unlock.isVisible()) {
    await page.locator('input[type=password]').fill(PASSWORD);
    await unlock.click();
  }
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
}

test('luồng chính: thiết lập, ghi chi có ảnh, xem các màn hình, dữ liệu còn sau khi tải lại', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await enter(page);

  // Ghi một khoản chi kèm ảnh chứng từ
  if (info.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Ghi chép nhanh' }).click();
    await page.getByRole('button', { name: 'Khoản chi' }).click();
  } else {
    await page.getByRole('button', { name: 'Ghi chép' }).first().click();
  }
  const title = `Latte ${info.project.name}`;
  await page.locator('#tx-amount').fill('65000');
  await page.getByRole('dialog').getByRole('button', { name: 'Cà phê & đồ uống', exact: true }).last().click();
  await page.getByPlaceholder('Ví dụ: Latte sáng').fill(title);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR4nO3NMQEAMAgAoLnUhjCOAa3g5wMFiOp8F/7JKhaLxWKxWCwWi8XilQEUzAH03uFrxgAAAABJRU5ErkJggg==', 'base64');
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'bien-lai.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('img[alt="bien-lai.png"]')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu giao dịch')).toBeVisible();

  // Dữ liệu vẫn còn sau khi tải lại trang
  await page.goto('/transactions');
  await page.reload();
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await page.getByText(title).filter({ visible: true }).first().click();
  await expect(page.getByText('Ảnh chứng từ (1)')).toBeVisible();

  for (const [path, heading] of [
    ['/accounts', 'Tài khoản & Ví'],
    ['/budgets', 'Ngân sách'],
    ['/savings', 'Mục tiêu tiết kiệm'],
    ['/debts', 'Công nợ'],
    ['/recurring', 'Giao dịch định kỳ'],
    ['/reports', 'Báo cáo tài chính'],
    ['/reports?tab=compare', 'Báo cáo tài chính'],
    ['/reports?tab=recap', 'Báo cáo tài chính'],
    ['/reports?tab=calendar', 'Báo cáo tài chính'],
    ['/reports?tab=networth', 'Báo cáo tài chính'],
    ['/reports?tab=counterparty', 'Báo cáo tài chính'],
    ['/reports?tab=accounts', 'Báo cáo tài chính'],
    ['/settings?tab=categories', 'Cài đặt'],
    ['/assistant', 'Trợ lý tài chính'],
    ['/more', 'Quản lý tiền'],
    ['/settings', 'Cài đặt'],
    ['/settings?tab=data', 'Cài đặt'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    // Không được tràn ngang (giao diện điện thoại)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `tràn ngang ở ${path}`).toBeLessThanOrEqual(0);
  }
  // Báo cáo riêng của một tài khoản: bấm thẻ tài khoản -> tab Báo cáo thu chi
  await page.goto('/accounts');
  await page.getByText('Xem báo cáo chi tiết ›').first().click();
  await expect(page.getByText('Dòng tiền của tài khoản')).toBeVisible();
  await expect(page.getByText('Số dư cuối tháng')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('tab', { name: 'Lịch sử giao dịch' }).click();
  await expect(page.getByRole('heading', { name: 'Lịch sử giao dịch' })).toBeVisible();

  await page.goto('/assistant');
  await page.getByRole('button', { name: 'Tháng này tôi đã chi bao nhiêu?' }).click();
  await expect(page.getByText(/Bạn đã chi/)).toBeVisible();

  // Khóa ứng dụng rồi mở lại
  await page.goto('/');
  await page.getByTitle('Khóa ứng dụng').click();
  await expect(page.getByRole('button', { name: 'Mở khóa' })).toBeVisible();
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();

  expect(errors.filter((e) => !/favicon|ResizeObserver/.test(e))).toEqual([]);
});

test('ảnh cá nhân: chọn ảnh đại diện và ảnh bìa, lưu lại sau khi tải trang', async ({ page }) => {
  await enter(page);
  // Ảnh PNG 40x30 sinh sẵn (không dùng ảnh thật của người dùng)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR4nO3NMQEAMAgAoLnUhjCOAa3g5wMFiOp8F/7JKhaLxWKxWCwWi8XilQEUzAH03uFrxgAAAABJRU5ErkJggg==', 'base64');
  await page.goto('/settings');
  const inputs = page.locator('input[type=file][accept="image/*"]');
  await inputs.nth(0).setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('img', { name: 'Ảnh đại diện' }).first()).toBeVisible();
  await inputs.nth(1).setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('img', { name: 'Ảnh bìa' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Tổng tài sản tiền hiện tại')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Ảnh đại diện' }).first()).toBeVisible();
  await page.reload();
  await enter(page);
  await expect(page.getByRole('img', { name: 'Ảnh đại diện' }).first()).toBeVisible();
});

test('giao diện điện thoại: thanh tiêu đề, nút quay lại và menu thao tác', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'chỉ áp dụng cho điện thoại');
  await enter(page);
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Tài khoản & Ví' })).toBeVisible();
  await page.getByRole('button', { name: 'Thêm thao tác' }).click();
  await page.getByRole('button', { name: 'Điều chỉnh số dư' }).click();
  await expect(page.getByRole('dialog').getByText('Số dư thực tế đang có')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/more');
  await page.getByRole('link', { name: 'Hạn mức chi' }).first().click();
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await expect(page).toHaveURL(/\/more$/);
});
