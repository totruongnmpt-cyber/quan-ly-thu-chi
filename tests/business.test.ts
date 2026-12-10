import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeEnv, setup } from './helpers.js';

let env: ReturnType<typeof makeEnv>;
beforeEach(() => {
  env = makeEnv();
});
afterEach(() => env.cleanup());

const M = '2026-11';
const range = `period=custom&from=2026-11-01&to=2026-11-30`;

async function balance(id: number) {
  return (await env.api.get(`/accounts/${id}`)).body.balance as number;
}
async function summary() {
  return (await env.api.get(`/reports?${range}`)).body.summary as { income: number; expense: number; net: number; savings_rate: number | null };
}
async function totalAssets() {
  return (await env.api.get(`/dashboard?${range}`)).body.kpi.total_assets as number;
}

describe('Test 1 - Thu và chi', () => {
  it('số dư, tổng thu, tổng chi, dòng tiền ròng đúng', async () => {
    const { cashId, cat } = await setup(env, 0);
    expect((await env.api.post('/transactions', { transaction_type: 'INCOME', transaction_date: '2026-11-05', amount: 10_000_000, account_id: cashId, category_id: cat('Lương') })).status).toBe(200);
    expect((await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-06', amount: 2_000_000, account_id: cashId, category_id: cat('Ăn uống') })).status).toBe(200);
    expect(await balance(cashId)).toBe(8_000_000);
    const s = await summary();
    expect(s.income).toBe(10_000_000);
    expect(s.expense).toBe(2_000_000);
    expect(s.net).toBe(8_000_000);
    expect(s.savings_rate).toBe(80);
  });

  it('từ chối số tiền <= 0, số lẻ, sai loại danh mục', async () => {
    const { cashId, cat } = await setup(env, 0);
    const base = { transaction_type: 'EXPENSE', transaction_date: '2026-11-05', account_id: cashId, category_id: cat('Ăn uống') };
    expect((await env.api.post('/transactions', { ...base, amount: 0 })).status).toBe(400);
    expect((await env.api.post('/transactions', { ...base, amount: -5 })).status).toBe(400);
    expect((await env.api.post('/transactions', { ...base, amount: 1000.5 })).status).toBe(400);
    expect((await env.api.post('/transactions', { ...base, amount: 1000, category_id: cat('Lương') })).status).toBe(400);
  });

  it('tỷ lệ tiết kiệm = null khi thu nhập bằng 0 (không chia cho 0)', async () => {
    const { cashId, cat } = await setup(env, 1_000_000);
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-05', amount: 100_000, account_id: cashId, category_id: cat('Ăn uống') });
    const s = await summary();
    expect(s.savings_rate).toBeNull();
    expect(s.net).toBe(-100_000);
  });
});

describe('Test 2 - Chuyển tiền', () => {
  it('chuyển tiền không làm đổi tổng tài sản, thu, chi', async () => {
    const { cashId: a } = await setup(env, 8_000_000);
    const b = (await env.api.post('/accounts', { name: 'B', account_type: 'BANK', opening_balance: 1_000_000, opening_date: '2026-01-01' })).body.id;
    const before = await summary();
    expect(await totalAssets()).toBe(9_000_000);
    const r = await env.api.post('/transactions', { transaction_type: 'TRANSFER', transaction_date: '2026-11-10', amount: 1_000_000, account_id: a, transfer_to_account_id: b });
    expect(r.status).toBe(200);
    expect(await balance(a)).toBe(7_000_000);
    expect(await balance(b)).toBe(2_000_000);
    expect(await totalAssets()).toBe(9_000_000);
    const after = await summary();
    expect(after.income).toBe(before.income);
    expect(after.expense).toBe(before.expense);
  });
  it('không cho chuyển sang chính tài khoản đó', async () => {
    const { cashId } = await setup(env, 1_000);
    const r = await env.api.post('/transactions', { transaction_type: 'TRANSFER', transaction_date: '2026-11-10', amount: 100, account_id: cashId, transfer_to_account_id: cashId });
    expect(r.status).toBe(400);
  });
});

describe('Test 3 & 4 - Sửa và xóa giao dịch', () => {
  it('sửa 2.000.000 -> 2.500.000 cập nhật số dư, báo cáo, ngân sách; xóa thì hoàn nguyên', async () => {
    const { cashId, cat } = await setup(env, 10_000_000);
    await env.api.post('/budgets', { category_id: cat('Ăn uống'), month: M, amount_limit: 5_000_000 });
    const t = (await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-06', amount: 2_000_000, account_id: cashId, category_id: cat('Ăn uống'), title: 'Đi chợ' })).body;
    expect(await balance(cashId)).toBe(8_000_000);
    const upd = await env.api.put(`/transactions/${t.id}`, { transaction_type: 'EXPENSE', transaction_date: '2026-11-06', amount: 2_500_000, account_id: cashId, category_id: cat('Ăn uống'), title: 'Đi chợ' });
    expect(upd.status).toBe(200);
    expect(await balance(cashId)).toBe(7_500_000);
    expect((await summary()).expense).toBe(2_500_000);
    let b = (await env.api.get(`/budgets?month=${M}`)).body.items[0];
    expect(b.spent).toBe(2_500_000);
    expect(b.remaining).toBe(2_500_000);

    expect((await env.api.del(`/transactions/${t.id}`)).status).toBe(200);
    expect(await balance(cashId)).toBe(10_000_000);
    expect((await summary()).expense).toBe(0);
    b = (await env.api.get(`/budgets?month=${M}`)).body.items[0];
    expect(b.spent).toBe(0);
    expect((await env.api.get(`/transactions/${t.id}`)).status).toBe(404);
    // audit log có ghi nhận
    const logs = env.store.db.prepare(`SELECT action FROM audit_logs WHERE entity_type='transaction' AND entity_id=?`).all(t.id) as { action: string }[];
    expect(logs.map((l) => l.action)).toEqual(['create', 'update', 'delete']);
  });
});

describe('Test 5 - Ngân sách', () => {
  it('ngân sách 5.000.000, chi 4.000.000 -> 80% và cảnh báo WARNING', async () => {
    const { cashId, cat } = await setup(env, 10_000_000);
    await env.api.post('/budgets', { category_id: cat('Ăn uống'), month: M, amount_limit: 5_000_000 });
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-03', amount: 4_000_000, account_id: cashId, category_id: cat('Ăn uống') });
    let b = (await env.api.get(`/budgets?month=${M}`)).body.items[0];
    expect(b.pct).toBe(80);
    expect(b.level).toBe('WARNING');
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-04', amount: 500_000, account_id: cashId, category_id: cat('Ăn uống') });
    b = (await env.api.get(`/budgets?month=${M}`)).body.items[0];
    expect(b.level).toBe('DANGER');
    await env.api.post('/transactions', { transaction_type: 'EXPENSE', transaction_date: '2026-11-04', amount: 500_000, account_id: cashId, category_id: cat('Ăn uống') });
    b = (await env.api.get(`/budgets?month=${M}`)).body.items[0];
    expect(b.pct).toBe(100);
    expect(b.level).toBe('OVER');
  });
  it('ngân sách 0 không gây lỗi; sao chép tháng trước', async () => {
    const { cat } = await setup(env, 0);
    await env.api.post('/budgets', { category_id: cat('Giải trí'), month: '2026-10', amount_limit: 0 });
    const b = (await env.api.get(`/budgets?month=2026-10`)).body.items[0];
    expect(b.pct).toBeNull();
    expect(b.level).toBe('OK');
    const c = await env.api.post('/budgets/copy-previous', { month: M });
    expect(c.body.copied).toBe(1);
  });
});

describe('Test 6 - Mục tiêu tiết kiệm', () => {
  it('mục tiêu 20.000.000, góp 5.000.000 -> 25%, không tạo chi phí, tổng tài sản không đổi', async () => {
    const { cashId } = await setup(env, 10_000_000);
    const assetsBefore = await totalAssets();
    const g = (await env.api.post('/savings', { name: 'Du lịch', target_amount: 20_000_000, start_date: '2026-11-01' })).body.id;
    expect((await env.api.post(`/savings/${g}/contributions`, { kind: 'DEPOSIT', amount: 5_000_000, contribution_date: '2026-11-02', from_account_id: cashId })).status).toBe(200);
    const goal = (await env.api.get(`/savings/${g}`)).body;
    expect(goal.current_amount).toBe(5_000_000);
    expect(goal.progress).toBe(25);
    expect((await summary()).expense).toBe(0);
    expect(await totalAssets()).toBe(assetsBefore);
    expect(await balance(cashId)).toBe(10_000_000);
  });
  it('mục tiêu có tài khoản tiết kiệm liên kết: tạo CHUYỂN TIỀN, tổng tài sản giữ nguyên', async () => {
    const { cashId } = await setup(env, 10_000_000);
    const sav = (await env.api.post('/accounts', { name: 'Tiết kiệm', account_type: 'SAVINGS', opening_balance: 0, opening_date: '2026-01-01' })).body.id;
    const g = (await env.api.post('/savings', { name: 'Quỹ', target_amount: 20_000_000, start_date: '2026-11-01', account_id: sav })).body.id;
    await env.api.post(`/savings/${g}/contributions`, { kind: 'DEPOSIT', amount: 5_000_000, contribution_date: '2026-11-02', from_account_id: cashId });
    expect(await balance(cashId)).toBe(5_000_000);
    expect(await balance(sav)).toBe(5_000_000);
    expect(await totalAssets()).toBe(10_000_000);
    expect((await summary()).expense).toBe(0);
    // rút vượt số tích lũy bị chặn
    expect((await env.api.post(`/savings/${g}/contributions`, { kind: 'WITHDRAW', amount: 6_000_000, contribution_date: '2026-11-03', from_account_id: cashId })).status).toBe(400);
    // xóa giao dịch chuyển tiền liên kết -> xóa luôn đóng góp
    const txs = (await env.api.get(`/transactions?savings_goal_id=${g}`)).body.items;
    await env.api.del(`/transactions/${txs[0].id}`);
    expect((await env.api.get(`/savings/${g}`)).body.current_amount).toBe(0);
    expect(await balance(cashId)).toBe(10_000_000);
  });
});

describe('Test 7 - Công nợ', () => {
  it('phải thu 5.000.000, thu hồi 2.000.000 -> còn 3.000.000, số dư +2.000.000, thu nhập không tính trùng', async () => {
    const { cashId } = await setup(env, 1_000_000);
    const d = (await env.api.post('/debts', { debt_type: 'RECEIVABLE', person_name: 'Lan', principal_amount: 5_000_000, start_date: '2026-11-01' })).body.id;
    const before = await balance(cashId);
    expect((await env.api.post(`/debts/${d}/payments`, { amount: 2_000_000, payment_date: '2026-11-10', account_id: cashId })).status).toBe(200);
    const debt = (await env.api.get(`/debts/${d}`)).body;
    expect(debt.remaining).toBe(3_000_000);
    expect(debt.paid_amount).toBe(2_000_000);
    expect(await balance(cashId)).toBe(before + 2_000_000);
    expect((await summary()).income).toBe(0);
    const dash = (await env.api.get(`/dashboard?${range}`)).body.kpi;
    expect(dash.receivable).toBe(3_000_000);
    // không cho trả vượt số còn lại
    expect((await env.api.post(`/debts/${d}/payments`, { amount: 3_000_001, payment_date: '2026-11-11', account_id: cashId })).status).toBe(400);
    await env.api.post(`/debts/${d}/payments`, { amount: 3_000_000, payment_date: '2026-11-11', account_id: cashId });
    expect((await env.api.get(`/debts/${d}`)).body.status).toBe('PAID');
  });
  it('cho vay có ghi dòng tiền: số dư giảm khi cho vay, xóa khoản nợ thì hoàn nguyên', async () => {
    const { cashId } = await setup(env, 10_000_000);
    const d = (await env.api.post('/debts', { debt_type: 'RECEIVABLE', person_name: 'Minh', principal_amount: 4_000_000, start_date: '2026-11-01', account_id: cashId, record_cash_flow: true })).body.id;
    expect(await balance(cashId)).toBe(6_000_000);
    expect((await summary()).expense).toBe(0);
    await env.api.post(`/debts/${d}/payments`, { amount: 1_000_000, payment_date: '2026-11-05', account_id: cashId });
    expect(await balance(cashId)).toBe(7_000_000);
    expect((await env.api.del(`/debts/${d}`)).status).toBe(200);
    expect(await balance(cashId)).toBe(10_000_000);
  });
  it('khoản phải trả: đi vay tăng số dư, trả nợ giảm số dư', async () => {
    const { cashId } = await setup(env, 0);
    const d = (await env.api.post('/debts', { debt_type: 'PAYABLE', person_name: 'Hương', principal_amount: 3_000_000, start_date: '2026-11-01', account_id: cashId, record_cash_flow: true })).body.id;
    expect(await balance(cashId)).toBe(3_000_000);
    await env.api.post(`/debts/${d}/payments`, { amount: 1_000_000, payment_date: '2026-11-05', account_id: cashId });
    expect(await balance(cashId)).toBe(2_000_000);
    expect((await env.api.get(`/dashboard?${range}`)).body.kpi.payable).toBe(2_000_000);
  });
});

describe('Test 8 - Dữ liệu lâu dài', () => {
  it('dữ liệu còn sau khi đăng xuất/đăng nhập và mở lại database', async () => {
    const { cashId, cat } = await setup(env, 0);
    await env.api.post('/transactions', { transaction_type: 'INCOME', transaction_date: '2026-11-05', amount: 1_234_000, account_id: cashId, category_id: cat('Lương') });
    await env.api.post('/auth/logout');
    expect((await env.api.get('/transactions')).status).toBe(401);
    expect((await env.api.post('/auth/login', { password: 'sai' })).status).toBe(401);
    expect((await env.api.post('/auth/login', { password: 'secret123' })).status).toBe(200);
    env.store.reopen();
    const list = (await env.api.get('/transactions')).body;
    expect(list.total).toBe(1);
    expect(list.items[0].amount).toBe(1_234_000);
  });
  it('mật khẩu không lưu dạng plaintext', async () => {
    await setup(env, 0);
    const p = env.store.db.prepare('SELECT password_hash FROM profiles').get() as { password_hash: string };
    expect(p.password_hash).not.toContain('secret123');
    expect(p.password_hash.startsWith('scrypt$')).toBe(true);
  });
  it('request thay đổi dữ liệu không có header chống CSRF bị từ chối', async () => {
    await setup(env, 0);
    const r = await env.agent.post('/api/accounts').send({});
    expect(r.status).toBe(403);
  });
});

describe('ảnh cá nhân', () => {
  it('chỉ nhận data URL ảnh hợp lệ và giới hạn dung lượng', async () => {
    const { cleanPhoto } = await import('../server/services/auth.js');
    expect(cleanPhoto('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
    expect(cleanPhoto(null)).toBeNull();
    expect(cleanPhoto('')).toBeNull();
    expect(() => cleanPhoto('javascript:alert(1)')).toThrow();
    expect(() => cleanPhoto('data:image/svg+xml;base64,AAAA')).toThrow();
    expect(() => cleanPhoto('data:image/jpeg;base64,' + 'A'.repeat(800_000))).toThrow();
  });
});

describe('Tính năng bổ sung: danh mục gợi ý, điều chỉnh số dư, tài chính hiện tại, đối tượng', () => {
  it('danh mục con được tạo sẵn và nút bổ sung không tạo trùng', async () => {
    await setup(env, 0);
    const cats = (await env.api.get('/categories')).body as { id: number; name: string; parent_id: number | null }[];
    const anUong = cats.find((c) => c.name === 'Ăn uống' && !c.parent_id)!;
    expect(cats.some((c) => c.name === 'Ăn sáng' && c.parent_id === anUong.id)).toBe(true);
    expect(cats.some((c) => c.name === 'Xăng xe')).toBe(true);
    const r = await env.api.post('/categories/suggested', {});
    expect(r.body.added).toBe(0);
    expect(((await env.api.get('/categories')).body as unknown[]).length).toBe(cats.length);
  });

  it('điều chỉnh số dư ghi đúng phần chênh lệch', async () => {
    const { cashId } = await setup(env, 1_000_000);
    await env.api.post(`/accounts/${cashId}/adjust`, { actual_balance: 850_000, date: '2026-11-10' });
    expect(await balance(cashId)).toBe(850_000);
    expect((await summary()).expense).toBe(150_000);
    await env.api.post(`/accounts/${cashId}/adjust`, { actual_balance: 900_000, date: '2026-11-11' });
    expect(await balance(cashId)).toBe(900_000);
    expect((await env.api.post(`/accounts/${cashId}/adjust`, { actual_balance: 900_000 })).status).toBe(400);
    // Ô trống hoặc chữ không được hiểu là 0đ
    for (const bad of [null, '', 'abc', 900_000.5]) expect((await env.api.post(`/accounts/${cashId}/adjust`, { actual_balance: bad })).status).toBe(400);
    expect(await balance(cashId)).toBe(900_000);
  });

  it('tài chính hiện tại = tổng có − tổng nợ', async () => {
    const { cashId } = await setup(env, 10_000_000);
    await env.api.post('/debts', { debt_type: 'RECEIVABLE', person_name: 'Lan', principal_amount: 2_000_000, start_date: '2026-11-01' });
    await env.api.post('/debts', { debt_type: 'PAYABLE', person_name: 'Hương', principal_amount: 3_000_000, start_date: '2026-11-01' });
    const n = (await env.api.get('/reports/net-worth')).body;
    expect(await balance(cashId)).toBe(10_000_000);
    expect(n.total_assets).toBe(12_000_000);
    expect(n.total_liabilities).toBe(3_000_000);
    expect(n.net_worth).toBe(9_000_000);
  });

  it('thu chi theo đối tượng', async () => {
    const { cashId, cat } = await setup(env, 0);
    const base = { transaction_date: '2026-11-05', account_id: cashId };
    await env.api.post('/transactions', { ...base, transaction_type: 'EXPENSE', amount: 300_000, category_id: cat('Ăn uống'), counterparty: 'Shopee' });
    await env.api.post('/transactions', { ...base, transaction_type: 'EXPENSE', amount: 200_000, category_id: cat('Ăn uống'), counterparty: 'shopee ' });
    await env.api.post('/transactions', { ...base, transaction_type: 'INCOME', amount: 1_000_000, category_id: cat('Lương'), counterparty: 'Cty ABC' });
    const items = (await env.api.get(`/reports/counterparty?${range}`)).body.items as { name: string; income: number; expense: number; count: number }[];
    expect(items.find((i) => i.name.toLowerCase() === 'shopee')).toMatchObject({ expense: 500_000, count: 2 });
    expect(items.find((i) => i.name === 'Cty ABC')).toMatchObject({ income: 1_000_000 });
  });
});

describe('Báo cáo theo tài khoản', () => {
  it('đầu kỳ + thu − chi + chuyển vào − chuyển ra = cuối kỳ; danh mục chỉ của tài khoản đó', async () => {
    const { cashId, cat } = await setup(env, 1_000_000);
    const bank = (await env.api.post('/accounts', { name: 'NH', account_type: 'BANK', opening_balance: 5_000_000, opening_date: '2026-01-01' })).body.id as number;
    const tx = (b: Record<string, unknown>) => env.api.post('/transactions', b);
    await tx({ transaction_type: 'EXPENSE', transaction_date: '2026-10-20', amount: 200_000, account_id: bank, category_id: cat('Ăn uống') });
    await tx({ transaction_type: 'INCOME', transaction_date: '2026-11-05', amount: 10_000_000, account_id: bank, category_id: cat('Lương') });
    await tx({ transaction_type: 'EXPENSE', transaction_date: '2026-11-06', amount: 300_000, account_id: bank, category_id: cat('Ăn uống') });
    await tx({ transaction_type: 'EXPENSE', transaction_date: '2026-11-06', amount: 50_000, account_id: cashId, category_id: cat('Ăn uống') });
    await tx({ transaction_type: 'TRANSFER', transaction_date: '2026-11-07', amount: 2_000_000, account_id: bank, transfer_to_account_id: cashId });
    const r = (await env.api.get(`/reports/account/${bank}?${range}`)).body;
    expect(r.flow.opening).toBe(4_800_000);
    expect(r.flow.income).toBe(10_000_000);
    expect(r.flow.expense).toBe(300_000);
    expect(r.flow.transfer_out).toBe(2_000_000);
    expect(r.flow.closing).toBe(12_500_000);
    expect(r.flow.opening + r.flow.income - r.flow.expense + r.flow.transfer_in - r.flow.transfer_out + r.flow.debt_in - r.flow.debt_out).toBe(r.flow.closing);
    expect(r.expense_by_category.total).toBe(300_000);
    expect(r.balance.at(-1).total).toBe(12_500_000);
    const list = (await env.api.get(`/reports/accounts?${range}`)).body.items as { account_id: number; transfer_in: number; expense: number; closing: number }[];
    const cash = list.find((x) => x.account_id === cashId)!;
    expect(cash.transfer_in).toBe(2_000_000);
    expect(cash.expense).toBe(50_000);
    expect(cash.closing).toBe(2_950_000);
  });
});

describe('Công nợ: sửa nhầm và tính vào tổng tài sản', () => {
  it('đổi đi vay <-> cho vay đảo chiều dòng tiền, số dư đúng lại', async () => {
    const { cashId } = await setup(env, 10_000_000);
    const d = (await env.api.post('/debts', { debt_type: 'PAYABLE', person_name: 'An', principal_amount: 2_000_000, start_date: '2026-11-01', account_id: cashId, record_cash_flow: true })).body.id;
    await env.api.post(`/debts/${d}/payments`, { amount: 500_000, payment_date: '2026-11-05', account_id: cashId });
    expect(await balance(cashId)).toBe(11_500_000); // +2tr vay, -0,5tr trả
    // Ghi nhầm: thật ra là cho An vay
    expect((await env.api.put(`/debts/${d}`, { debt_type: 'RECEIVABLE', person_name: 'An', principal_amount: 2_000_000, start_date: '2026-11-01' })).status).toBe(200);
    expect(await balance(cashId)).toBe(8_500_000); // -2tr cho vay, +0,5tr thu nợ
    const debt = (await env.api.get(`/debts/${d}`)).body;
    expect(debt.debt_type).toBe('RECEIVABLE');
    expect(debt.remaining).toBe(1_500_000);
    expect((await summary()).expense).toBe(0);
    // Bỏ ghi nhận tiền lúc phát sinh
    await env.api.put(`/debts/${d}`, { debt_type: 'RECEIVABLE', person_name: 'An', principal_amount: 2_000_000, start_date: '2026-11-01', record_cash_flow: false });
    expect(await balance(cashId)).toBe(10_500_000);
  });
  it('tổng tài sản trừ khoản phải trả, cộng phải thu; tắt thì không tính', async () => {
    const { cashId } = await setup(env, 10_000_000);
    const pay = (await env.api.post('/debts', { debt_type: 'PAYABLE', person_name: 'Ngân hàng', principal_amount: 3_000_000, start_date: '2026-11-01' })).body.id;
    await env.api.post('/debts', { debt_type: 'RECEIVABLE', person_name: 'Bình', principal_amount: 1_000_000, start_date: '2026-11-01' });
    let k = (await env.api.get(`/dashboard?${range}`)).body.kpi;
    expect(k.cash_total).toBe(10_000_000);
    expect(k.debt_included).toBe(-2_000_000);
    expect(k.total_assets).toBe(8_000_000);
    await env.api.post(`/debts/${pay}/include`, { include: false });
    k = (await env.api.get(`/dashboard?${range}`)).body.kpi;
    expect(k.total_assets).toBe(11_000_000);
    // tiết kiệm không liên kết tài khoản: mặc định không tính, bật thì cộng
    const g = (await env.api.post('/savings', { name: 'Heo đất', target_amount: 5_000_000, start_date: '2026-11-01' })).body.id;
    await env.api.post(`/savings/${g}/contributions`, { kind: 'DEPOSIT', amount: 400_000, contribution_date: '2026-11-02' });
    expect((await env.api.get(`/dashboard?${range}`)).body.kpi.total_assets).toBe(11_000_000);
    await env.api.post(`/savings/${g}/include`, { include: true });
    expect((await env.api.get(`/dashboard?${range}`)).body.kpi.total_assets).toBe(11_400_000);
    expect(cashId).toBeGreaterThan(0);
  });
});
