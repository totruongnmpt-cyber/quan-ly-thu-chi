import ExcelJS from 'exceljs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, nextOccurrence, todayVN } from '../server/lib/dates.js';
import { formatVND, parseMoneyString, safeSum } from '../server/lib/money.js';
import { makeEnv, setup } from './helpers.js';

let env: ReturnType<typeof makeEnv>;
beforeEach(() => {
  env = makeEnv();
});
afterEach(() => env.cleanup());

describe('Test 9 - Ngày tháng theo múi giờ Việt Nam', () => {
  it('todayVN: 17:30 UTC ngày 30/11 là 00:30 ngày 01/12 ở Việt Nam', () => {
    expect(todayVN(new Date('2026-11-30T17:30:00Z'))).toBe('2026-12-01');
    expect(todayVN(new Date('2026-11-30T16:59:59Z'))).toBe('2026-11-30');
  });
  it('giao dịch 23:59 ngày 30/11 và 00:00 ngày 01/12 nằm đúng tháng', async () => {
    const { cashId, cat } = await setup(env, 0);
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-30', transaction_time: '23:59', amount: 100_000, account_id: cashId, category_id: cat('Ăn uống') });
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-12-01', transaction_time: '00:00', amount: 200_000, account_id: cashId, category_id: cat('Ăn uống') });
    const nov = (await env.api.get('/reports?period=month:2026-11')).body;
    const dec = (await env.api.get('/reports?period=month:2026-12')).body;
    expect(nov.summary.expense).toBe(100_000);
    expect(dec.summary.expense).toBe(200_000);
    expect(nov.series.find((d: { period: string }) => d.period === '2026-11-30').expense).toBe(100_000);
    expect(dec.series.find((d: { period: string }) => d.period === '2026-12-01').expense).toBe(200_000);
  });
  it('định kỳ hàng tháng giữ ngày 31 (31/01 -> 28/02 -> 31/03)', () => {
    expect(nextOccurrence('2026-01-31', 'MONTHLY', 31)).toBe('2026-02-28');
    expect(nextOccurrence('2026-02-28', 'MONTHLY', 31)).toBe('2026-03-31');
    expect(nextOccurrence('2026-11-30', 'QUARTERLY', 30)).toBe('2027-02-28');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });
});

describe('Tiền tệ', () => {
  it('parse và định dạng VND không làm tròn âm thầm', () => {
    expect(parseMoneyString('1.250.000')).toBe(1_250_000);
    expect(parseMoneyString('1,250,000 ₫')).toBe(1_250_000);
    expect(parseMoneyString('-500.000')).toBe(-500_000);
    expect(parseMoneyString('1250000,00')).toBe(1_250_000);
    expect(parseMoneyString('1250,5')).toBeNull();
    expect(parseMoneyString('abc')).toBeNull();
    expect(formatVND(1_250_000)).toBe('1.250.000 ₫');
    expect(() => safeSum([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  });
});

describe('Test 10 - Import/Export', () => {
  it('import hợp lệ, phát hiện dòng lỗi, phát hiện trùng, export và đối chiếu tổng tiền', async () => {
    const { cashId } = await setup(env, 0);
    const csv =
      'Ngày,Loại,Số tiền,Nội dung,Danh mục,Tài khoản\n' +
      '05/11/2026,Thu,"10.000.000",Lương,Lương,Tiền mặt\n' +
      '06/11/2026,Chi,65000,Latte,Cà phê & đồ uống,Tiền mặt\n' +
      '07/11/2026,Chi,120000,Ăn trưa,Ăn uống,\n' +
      '31/02/2026,Chi,1000,Sai ngày,Ăn uống,Tiền mặt\n' +
      '08/11/2026,Chi,abc,Sai số,Ăn uống,Tiền mặt\n' +
      '09/11/2026,Chi,5000,Không có DM,Danh mục lạ,Tiền mặt\n' +
      '06/11/2026,Chi,65000,Latte,Cà phê & đồ uống,Tiền mặt\n';
    const parsed = (await env.agent.post('/api/import/parse').set('x-mmc-client', '1').attach('file', Buffer.from(csv, 'utf8'), 'data.csv')).body;
    expect(parsed.total).toBe(7);
    expect(parsed.mapping.date).toBe(0);
    expect(parsed.mapping.amount).toBe(2);
    const req = { rows: parsed.rows, mapping: parsed.mapping, default_account_id: cashId };
    const val = (await env.api.post('/import/validate', req)).body as { ok: boolean; duplicate: boolean; row: number }[];
    expect(val.filter((r) => r.ok).length).toBe(4);
    expect(val.filter((r) => !r.ok).map((r) => r.row)).toEqual([5, 6, 7]);
    expect(val.filter((r) => r.duplicate).map((r) => r.row)).toEqual([8]);

    const strict = (await env.api.post('/import/commit', { ...req, mode: 'strict' })).body;
    expect(strict.rejected).toBe(true);
    expect((await env.api.get('/transactions')).body.total).toBe(0);

    const ok = (await env.api.post('/import/commit', { ...req, mode: 'valid_only', skip_duplicates: true })).body;
    expect(ok.imported).toBe(3);
    expect(ok.skipped_duplicates).toBe(1);
    expect(ok.errors.length).toBe(3);
    const s = (await env.api.get('/reports?period=month:2026-11')).body.summary;
    expect(s.income).toBe(10_000_000);
    expect(s.expense).toBe(185_000);

    // import lại cùng file -> tất cả đều trùng
    const again = (await env.api.post('/import/validate', req)).body as { duplicate: boolean; ok: boolean }[];
    expect(again.filter((r) => r.ok && !r.duplicate).length).toBe(0);

    // export XLSX và mở lại
    const x = await env.agent.get('/api/transactions/export?format=xlsx&from=2026-11-01&to=2026-11-30').buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).getCell(8).value).toBe('Số tiền');
    let total = 0;
    ws.eachRow((row, i) => {
      if (i > 1) total += row.getCell(8).value as number;
    });
    expect(total).toBe(10_185_000);

    // export CSV: có BOM, tiền là số
    const c = await env.agent.get('/api/transactions/export?format=csv');
    expect(c.text.charCodeAt(0)).toBe(0xfeff);
    expect(c.text).toContain('10000000');

    // hoàn tác import
    const undo = (await env.api.post('/import/undo', { batch_id: ok.batch_id })).body;
    expect(undo.removed).toBe(3);
  });
});

describe('Định kỳ, công nợ đến hạn & thông báo', () => {
  it('định kỳ không tự ghi giao dịch; xác nhận mới tạo giao dịch và lùi kỳ', async () => {
    const { cashId, cat } = await setup(env, 0);
    const today = todayVN();
    const id = (await env.api.post('/recurring', { title: 'Netflix', transaction_type: 'EXPENSE', amount: 260_000, category_id: cat('Giải trí'), account_id: cashId, frequency: 'MONTHLY', next_due_date: today })).body.id;
    const n = (await env.api.get('/notifications')).body;
    expect(n.items.some((x: { notification_type: string }) => x.notification_type === 'RECURRING')).toBe(true);
    expect((await env.api.get('/transactions')).body.total).toBe(0);
    const tx = (await env.api.post(`/recurring/${id}/confirm`, {})).body;
    expect(tx.amount).toBe(260_000);
    expect((await env.api.get('/transactions')).body.total).toBe(1);
    const r = (await env.api.get('/recurring')).body[0];
    expect(r.next_due_date).toBe(nextOccurrence(today, 'MONTHLY', Number(today.slice(8))));
  });
});

describe('Trợ lý tài chính', () => {
  it('trả lời dựa trên dữ liệu thật và nêu kỳ phân tích', async () => {
    const { cashId, cat } = await setup(env, 0);
    const today = todayVN();
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: today, amount: 150_000, account_id: cashId, category_id: cat('Cà phê & đồ uống') });
    const a = (await env.api.post('/assistant/ask', { question: 'Tháng này tôi đã chi bao nhiêu?' })).body;
    expect(a.intent).toBe('expense');
    expect(a.answer).toContain('150.000');
    expect(a.period).toBeTruthy();
    const b = (await env.api.post('/assistant/ask', { question: 'Danh mục nào chi nhiều nhất?' })).body;
    expect(b.answer).toContain('Cà phê & đồ uống');
  });
});

describe('Backup & restore', () => {
  it('tạo bản sao lưu, thay đổi dữ liệu, khôi phục về trạng thái cũ', async () => {
    const { cashId, cat } = await setup(env, 0);
    await env.api.post('/transactions', { transaction_type: 'INCOME', transaction_date: '2026-11-05', amount: 1_000_000, account_id: cashId, category_id: cat('Lương') });
    const b = (await env.api.post('/backup')).body;
    expect(b.name).toMatch(/^mmc-backup-.*\.zip$/);
    await env.api.post('/transactions', { transaction_type: 'INCOME', transaction_date: '2026-11-06', amount: 2_000_000, account_id: cashId, category_id: cat('Lương') });
    expect((await env.api.get('/transactions')).body.total).toBe(2);
    expect((await env.api.post('/backup/restore-local', { name: b.name, confirm: 'sai' })).status).toBe(400);
    const r = await env.api.post('/backup/restore-local', { name: b.name, confirm: 'KHOI PHUC' });
    expect(r.status).toBe(200);
    expect(r.body.safety_backup).toMatch(/before-restore/);
    expect((await env.api.get('/transactions')).body.total).toBe(1);
  });
});
