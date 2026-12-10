// Bảng định tuyến /api chạy trong trình duyệt: giống hệt server/app.ts nhưng gọi thẳng các service.
import { ZodError } from 'zod';
import type { Ctx } from '../../server/context';
import { AppError, badRequest } from '../../server/lib/errors';
import { hourVN, todayVN } from '../../server/lib/dates';
import * as accounts from '../../server/services/accounts';
import * as assistant from '../../server/services/assistant';
import * as attachments from '../../server/services/attachments';
import * as auth from '../../server/services/auth';
import * as budgets from '../../server/services/budgets';
import * as categories from '../../server/services/categories';
import * as debts from '../../server/services/debts';
import * as demo from '../../server/services/demo';
import * as io from '../../server/services/importExport';
import * as notifications from '../../server/services/notifications';
import * as recurring from '../../server/services/recurring';
import * as reports from '../../server/services/reports';
import * as savings from '../../server/services/savings';
import * as tx from '../../server/services/transactions';
import * as engine from './engine';

export class FileOut {
  constructor(
    public data: Uint8Array,
    public name: string,
    public type: string,
  ) {}
}

export class LocalError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

interface Req {
  method: string;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
}
type Handler = (req: Req, ctx: Ctx) => unknown;

const TOKEN_KEY = 'mmc_session';
const token = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  },
  set: (t: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* chế độ riêng tư */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

const routes: { method: string; re: RegExp; keys: string[]; fn: Handler; pub: boolean }[] = [];
const add = (pub: boolean) => (method: string, path: string, fn: Handler) => {
  const keys: string[] = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, fn, pub });
};
const P = add(true);
const H = add(false);
const get = (p: string, fn: Handler) => H('GET', p, fn);
const post = (p: string, fn: Handler) => H('POST', p, fn);
const put = (p: string, fn: Handler) => H('PUT', p, fn);
const del = (p: string, fn: Handler) => H('DELETE', p, fn);

const id = (req: Req, key = 'id') => {
  const n = Number(req.params[key]);
  if (!Number.isInteger(n) || n <= 0) throw badRequest('Mã không hợp lệ');
  return n;
};
const qNum = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v));
const qStr = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined);
const range = (req: Req) => {
  const rr = reports.resolveRange(qStr(req.query.period), qStr(req.query.from), qStr(req.query.to));
  return { ...rr, account_id: qNum(req.query.account_id), category_id: qNum(req.query.category_id) };
};
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sheet = async (sheets: io.Sheet[], base: string, format: unknown) =>
  format === 'csv' ? new FileOut(io.toCsv(sheets[0]), `${base}.csv`, 'text/csv; charset=utf-8') : new FileOut(await io.toXlsx(sheets), `${base}.xlsx`, XLSX);
const month = (req: Req) => qStr(req.query.month) ?? todayVN().slice(0, 7);
const db = () => engine.getDb().asDB();

// ---------- Auth ----------
P('GET', '/auth/status', () => {
  const profile = auth.getProfile(db());
  if (!profile) return { initialized: false, authenticated: false };
  try {
    const userId = auth.validateSession(db(), token.get(), false);
    return { initialized: true, authenticated: true, profile, settings: auth.getAllSettings(db(), userId), today: todayVN(), hour: hourVN() };
  } catch (e) {
    return { initialized: true, authenticated: false, locked: (e as AppError).code === 'LOCKED', display_name: profile.display_name };
  }
});
P('POST', '/auth/setup', (req) => {
  token.set(auth.setupApp(db(), req.body).token);
  return { ok: true };
});
P('POST', '/auth/login', (req) => {
  token.set(auth.login(db(), req.body?.password).token);
  return { ok: true };
});
P('POST', '/auth/logout', () => {
  auth.destroySession(db(), token.get());
  token.clear();
  return { ok: true };
});
post('/auth/change-password', (req, ctx) => {
  auth.changePassword(ctx.db, ctx.userId, req.body?.old_password, req.body?.new_password);
  token.set(auth.login(ctx.db, req.body?.new_password).token);
  return { ok: true };
});
get('/auth/ping', () => ({ ok: true }));

// ---------- Settings ----------
get('/settings', (_r, ctx) => ({ profile: auth.getProfile(ctx.db), settings: auth.getAllSettings(ctx.db, ctx.userId), has_demo: demo.hasDemo(ctx) }));
put('/settings', (req, ctx) => {
  const allowed = ['theme', 'dark_mode', 'auto_lock_minutes', 'hide_amounts', 'week_start', 'dashboard_period'];
  const body = req.body ?? {};
  ctx.db.transaction(() => {
    for (const k of allowed) if (k in body) auth.setSetting(ctx.db, ctx.userId, k, body[k] === null ? null : String(body[k]));
    for (const k of auth.PHOTO_KEYS) if (k in body) auth.setSetting(ctx.db, ctx.userId, k, auth.cleanPhoto(body[k]));
    if (typeof body.display_name === 'string' && body.display_name.trim()) {
      ctx.db.prepare('UPDATE profiles SET display_name=?, updated_at=? WHERE id=?').run(body.display_name.trim().slice(0, 60), new Date().toISOString(), ctx.userId);
    }
  })();
  return { profile: auth.getProfile(ctx.db), settings: auth.getAllSettings(ctx.db, ctx.userId) };
});

// ---------- Accounts / categories ----------
get('/accounts', (req, ctx) => accounts.listAccounts(ctx, { includeInactive: req.query.all === '1' }));
post('/accounts', (req, ctx) => accounts.createAccount(ctx, req.body));
get('/accounts/:id', (req, ctx) => accounts.getAccount(ctx, id(req)));
post('/accounts/:id/adjust', (req, ctx) => accounts.adjustBalance(ctx, id(req), req.body ?? {}, tx.createTransaction));
put('/accounts/:id', (req, ctx) => accounts.updateAccount(ctx, id(req), req.body));
del('/accounts/:id', (req, ctx) => (accounts.deleteAccount(ctx, id(req)), { ok: true }));
get('/categories', (req, ctx) => categories.listCategories(ctx, { includeArchived: req.query.all === '1' }));
post('/categories/suggested', (_r, ctx) => ({ added: ctx.db.transaction(() => auth.addSuggestedCategories(ctx.db, ctx.userId))() }));
post('/categories', (req, ctx) => categories.createCategory(ctx, req.body));
put('/categories/:id', (req, ctx) => categories.updateCategory(ctx, id(req), req.body));
del('/categories/:id', (req, ctx) => (categories.deleteCategory(ctx, id(req)), { ok: true }));

// ---------- Transactions ----------
const txFilters = (req: Req): tx.TxFilters => ({
  type: qStr(req.query.type),
  from: qStr(req.query.from),
  to: qStr(req.query.to),
  account_id: qNum(req.query.account_id),
  category_id: qNum(req.query.category_id),
  q: qStr(req.query.q),
  sort: qStr(req.query.sort) as tx.TxFilters['sort'],
  order: qStr(req.query.order) as tx.TxFilters['order'],
  page: qNum(req.query.page),
  page_size: qNum(req.query.page_size),
  debt_id: qNum(req.query.debt_id),
  savings_goal_id: qNum(req.query.savings_goal_id),
  min_amount: qNum(req.query.min_amount),
  max_amount: qNum(req.query.max_amount),
  has_attachment: req.query.has_attachment === '1',
});
get('/transactions', (req, ctx) => tx.listTransactions(ctx, txFilters(req)));
get('/transactions/export', (req, ctx) => sheet([io.transactionsSheet(ctx, txFilters(req))], `giao-dich-${todayVN()}`, req.query.format));
post('/transactions', (req, ctx) => tx.createTransaction(ctx, req.body));
post('/transactions/bulk-delete', (req, ctx) => tx.bulkDeleteTransactions(ctx, (req.body?.ids ?? []).map(Number)));
get('/transactions/:id', (req, ctx) => tx.getTransaction(ctx, id(req)));
put('/transactions/:id', (req, ctx) => tx.updateTransaction(ctx, id(req), req.body));
del('/transactions/:id', (req, ctx) => (tx.deleteTransaction(ctx, id(req)), { ok: true }));

// ---------- Attachments ----------
const MAX_UPLOAD = 10 * 1024 * 1024;
post('/attachments', async (req, ctx) => {
  const files = (req.body?.files ?? []) as File[];
  if (!files.length) throw badRequest('Chưa chọn tệp');
  if (files.length > 10) throw badRequest('Tối đa 10 tệp mỗi lần');
  const out = [];
  for (const f of files) {
    if (f.size > MAX_UPLOAD) throw badRequest('Tệp quá lớn (tối đa 10MB)');
    out.push(await attachments.saveAttachment(ctx, { originalname: f.name, buffer: new Uint8Array(await f.arrayBuffer()), size: f.size }));
  }
  return out;
});
get('/attachments/:id', async (req, ctx) => {
  const f = await attachments.getAttachmentFile(ctx, id(req));
  return new FileOut(f.data, f.name, f.mime);
});

// ---------- Budgets ----------
get('/budgets', (req, ctx) => budgets.budgetSummary(ctx, month(req)));
post('/budgets', (req, ctx) => ({ id: budgets.createBudget(ctx, req.body) }));
post('/budgets/copy-previous', (req, ctx) => budgets.copyPreviousMonth(ctx, String(req.body?.month ?? todayVN().slice(0, 7))));
get('/budgets/export', (req, ctx) => sheet([io.budgetsSheet(ctx, month(req))], `ngan-sach-${month(req)}`, req.query.format));
put('/budgets/:id', (req, ctx) => (budgets.updateBudget(ctx, id(req), req.body), { ok: true }));
get('/budgets/:id/history', (req, ctx) => budgets.budgetHistory(ctx, id(req)));
del('/budgets/:id', (req, ctx) => (budgets.deleteBudget(ctx, id(req)), { ok: true }));

// ---------- Savings ----------
get('/savings', (_r, ctx) => savings.listGoals(ctx));
post('/savings', (req, ctx) => ({ id: savings.createGoal(ctx, req.body) }));
get('/savings/:id', (req, ctx) => savings.getGoal(ctx, id(req)));
put('/savings/:id', (req, ctx) => (savings.updateGoal(ctx, id(req), req.body), { ok: true }));
post('/savings/:id/include', (req, ctx) => (savings.setGoalInclude(ctx, id(req), req.body?.include), { ok: true }));
post('/savings/:id/status', (req, ctx) => (savings.setGoalStatus(ctx, id(req), req.body?.status), { ok: true }));
del('/savings/:id', (req, ctx) => (savings.deleteGoal(ctx, id(req)), { ok: true }));
post('/savings/:id/contributions', (req, ctx) => ({ id: savings.addContribution(ctx, id(req), req.body) }));
del('/savings/:id/contributions/:cid', (req, ctx) => (savings.deleteContribution(ctx, id(req), id(req, 'cid')), { ok: true }));

// ---------- Debts ----------
get('/debts', (req, ctx) => ({ items: debts.listDebts(ctx, { type: qStr(req.query.type), status: qStr(req.query.status) }), totals: debts.debtTotals(ctx) }));
get('/debts/export', (req, ctx) => sheet([io.debtsSheet(ctx)], `cong-no-${todayVN()}`, req.query.format));
post('/debts', (req, ctx) => ({ id: debts.createDebt(ctx, req.body) }));
get('/debts/:id', (req, ctx) => debts.getDebt(ctx, id(req)));
put('/debts/:id', (req, ctx) => (debts.updateDebt(ctx, id(req), req.body), { ok: true }));
post('/debts/:id/include', (req, ctx) => (debts.setDebtInclude(ctx, id(req), req.body?.include), { ok: true }));
post('/debts/:id/status', (req, ctx) => (debts.setDebtStatus(ctx, id(req), req.body?.status), { ok: true }));
del('/debts/:id', (req, ctx) => (debts.deleteDebt(ctx, id(req)), { ok: true }));
post('/debts/:id/payments', (req, ctx) => ({ id: debts.addPayment(ctx, id(req), req.body) }));
del('/debts/:id/payments/:pid', (req, ctx) => (debts.deletePayment(ctx, id(req), id(req, 'pid')), { ok: true }));

// ---------- Recurring / notifications ----------
get('/recurring', (_r, ctx) => recurring.listRecurring(ctx));
post('/recurring', (req, ctx) => ({ id: recurring.createRecurring(ctx, req.body) }));
put('/recurring/:id', (req, ctx) => (recurring.updateRecurring(ctx, id(req), req.body), { ok: true }));
del('/recurring/:id', (req, ctx) => (recurring.deleteRecurring(ctx, id(req)), { ok: true }));
post('/recurring/:id/confirm', (req, ctx) => recurring.confirmRecurring(ctx, id(req), req.body));
post('/recurring/:id/skip', (req, ctx) => recurring.skipRecurring(ctx, id(req)));
get('/notifications', (_r, ctx) => notifications.listNotifications(ctx));
post('/notifications/read', (req, ctx) => (notifications.markRead(ctx, req.body?.id ? Number(req.body.id) : undefined), { ok: true }));

// ---------- Dashboard & reports ----------
get('/dashboard', (req, ctx) => ({ ...reports.dashboard(ctx, range(req)), label: range(req).label }));
get('/reports', (req, ctx) => {
  const f = range(req);
  const gran = (Date.parse(f.to) - Date.parse(f.from)) / 86400000 <= 62 ? 'day' : 'month';
  return {
    range: f,
    summary: reports.summary(ctx, f),
    expense_by_category: reports.byCategory(ctx, 'EXPENSE', f),
    income_by_category: reports.byCategory(ctx, 'INCOME', f),
    series: reports.series(ctx, f, gran),
    granularity: gran,
    cashflow: reports.cashflow(ctx, f),
    asset_history: reports.assetHistory(ctx, f.from, f.to < todayVN() ? f.to : todayVN(), gran),
    top_expenses: reports.topTransactions(ctx, f, 'EXPENSE', 10),
  };
});
get('/reports/net-worth', (_r, ctx) => reports.netWorth(ctx));
get('/reports/accounts', (req, ctx) => { const f = range(req); return { range: f, items: reports.byAccount(ctx, f) }; });
get('/reports/account/:id', (req, ctx) => reports.accountReport(ctx, id(req), range(req)));
get('/reports/counterparty', (req, ctx) => { const f = range(req); return { range: f, items: reports.byCounterparty(ctx, f) }; });
get('/reports/compare', (req, ctx) => reports.compareMonths(ctx, month(req), { account_id: qNum(req.query.account_id) }));
get('/reports/budget', (req, ctx) => budgets.budgetSummary(ctx, month(req)));
get('/reports/savings', (_r, ctx) => reports.savingsReport(ctx));
get('/reports/debts', (_r, ctx) => reports.debtReport(ctx));
get('/reports/recap', (req, ctx) => reports.monthlyRecap(ctx, month(req)));
get('/reports/export', (req, ctx) => {
  const f = range(req);
  return sheet(io.reportSheets(ctx, f.from, f.to), `bao-cao-${f.from}-${f.to}`, req.query.format);
});

// ---------- Assistant ----------
get('/assistant/suggestions', () => assistant.SUGGESTED_QUESTIONS);
post('/assistant/ask', (req, ctx) => assistant.ask(ctx, String(req.body?.question ?? '').slice(0, 300)));

// ---------- Import / export ----------
get('/import/template', async (req) =>
  req.query.format === 'csv' ? new FileOut(io.templateCsv(), 'mau-import-giao-dich.csv', 'text/csv; charset=utf-8') : new FileOut(await io.templateXlsx(), 'mau-import-giao-dich.xlsx', XLSX),
);
post('/import/parse', async (req) => {
  const f = req.body?.file as File | undefined;
  if (!f) throw badRequest('Chưa chọn file');
  if (f.size > MAX_UPLOAD) throw badRequest('File quá lớn (tối đa 10MB)');
  return io.parseImportFile({ originalname: f.name, buffer: new Uint8Array(await f.arrayBuffer()) });
});
post('/import/validate', (req, ctx) => io.validateImport(ctx, req.body));
post('/import/commit', (req, ctx) => io.commitImport(ctx, req.body));
post('/import/undo', (req, ctx) => io.undoImport(ctx, String(req.body?.batch_id ?? '')));
get('/export/categories', (req, ctx) => sheet([io.categoriesSheet(ctx)], 'danh-muc', req.query.format));
get('/export/accounts', (req, ctx) => sheet([io.accountsSheet(ctx)], 'tai-khoan', req.query.format));
get('/export/all.json', (_r, ctx) => {
  const tables = ['profiles', 'accounts', 'categories', 'transactions', 'attachments', 'budgets', 'budget_history', 'savings_goals', 'savings_contributions', 'debts', 'debt_payments', 'recurring_transactions', 'notifications', 'app_settings', 'audit_logs'];
  const out: Record<string, unknown> = { app: 'MY MONEY CAFÉ', exported_at: new Date().toISOString(), money_unit: 'VND (integer)' };
  for (const t of tables) {
    const rows = ctx.db.prepare(`SELECT * FROM ${t}`).all() as Record<string, unknown>[];
    out[t] = t === 'profiles' ? rows.map(({ password_hash: _p, ...r }) => r) : rows;
  }
  return new FileOut(new TextEncoder().encode(JSON.stringify(out, null, 2)), `my-money-cafe-du-lieu-${todayVN()}.json`, 'application/json');
});
get('/export/all.xlsx', async (_r, ctx) =>
  new FileOut(
    await io.toXlsx([io.transactionsSheet(ctx, {}), io.accountsSheet(ctx), io.categoriesSheet(ctx), io.budgetsSheet(ctx, todayVN().slice(0, 7)), io.debtsSheet(ctx)]),
    `my-money-cafe-toan-bo-${todayVN()}.xlsx`,
    XLSX,
  ),
);

// ---------- Backup / restore ----------
get('/backup', () => engine.listSnapshots());
post('/backup', () => engine.createSnapshot('manual'));
get('/backup/:name', async (req) => new FileOut(await engine.snapshotZip(decodeURIComponent(req.params.name)), decodeURIComponent(req.params.name), 'application/zip'));
get('/backup-full', async () => new FileOut(await engine.buildBackupZip(), `mmc-backup-day-du-${todayVN()}.zip`, 'application/zip'));
post('/backup/restore', async (req) => {
  if (req.body?.confirm !== 'KHOI PHUC') throw badRequest('Cần gõ "KHOI PHUC" để xác nhận ghi đè dữ liệu');
  const f = req.body?.file as File | undefined;
  if (!f) throw badRequest('Chưa chọn file sao lưu');
  try {
    return await engine.restoreFromFile(f.name, new Uint8Array(await f.arrayBuffer()));
  } catch (e) {
    throw badRequest((e as Error).message);
  }
});
post('/backup/restore-local', async (req) => {
  if (req.body?.confirm !== 'KHOI PHUC') throw badRequest('Cần gõ "KHOI PHUC" để xác nhận ghi đè dữ liệu');
  try {
    return await engine.restoreSnapshot(String(req.body?.name ?? ''));
  } catch (e) {
    throw badRequest((e as Error).message);
  }
});

// ---------- Demo ----------
post('/demo/seed', (_r, ctx) => (demo.seedDemo(ctx), { ok: true }));
post('/demo/clear', (req, ctx) => {
  if (req.body?.confirm !== true) throw badRequest('Cần xác nhận trước khi xóa dữ liệu DEMO');
  return demo.clearDemo(ctx);
});

// ---------- Dispatcher ----------
function toLocalError(err: unknown): LocalError {
  if (err instanceof LocalError) return err;
  if (err instanceof ZodError) return new LocalError(400, err.issues[0]?.message ?? 'Dữ liệu không hợp lệ', 'VALIDATION');
  if (err instanceof AppError) return new LocalError(err.status, err.message, err.code);
  const msg = (err as Error)?.message ?? String(err);
  if (/FOREIGN KEY|CHECK constraint|UNIQUE constraint/.test(msg)) return new LocalError(400, 'Dữ liệu vi phạm ràng buộc: ' + msg, 'CONSTRAINT');
  console.error('[local-api]', msg);
  return new LocalError(500, 'Lỗi hệ thống, vui lòng thử lại', 'INTERNAL');
}

let queue: Promise<unknown> = Promise.resolve();

/** Xử lý 1 request /api ngay trên máy. Các request chạy tuần tự để database luôn nhất quán. */
export function handle(method: string, url: string, body?: unknown): Promise<unknown> {
  const run = async () => {
    await engine.ready();
    const u = new URL(url, 'http://local');
    const path = u.pathname;
    const query = Object.fromEntries(u.searchParams.entries());
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const req: Req = { method, params, query, body };
      try {
        let out: unknown;
        if (r.pub) out = await r.fn(req, undefined as unknown as Ctx);
        else {
          const userId = auth.validateSession(db(), token.get());
          out = await r.fn(req, { db: db(), userId, files: engine.browserFiles });
        }
        if (method !== 'GET') {
          await engine.persist();
          if (!/^\/(auth|backup$|notifications)/.test(path)) engine.notifyLocalChange();
        }
        return out;
      } catch (e) {
        throw toLocalError(e);
      }
    }
    throw new LocalError(404, 'API không tồn tại', 'NOT_FOUND');
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

/** Chạy một việc độc quyền với database (không xen với request khác), dùng cho đồng bộ. */
export function exclusive<T>(fn: () => Promise<T> | T): Promise<T> {
  const run = async () => {
    await engine.ready();
    return fn();
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

/** Dọn ảnh mồ côi + sao lưu tự động mỗi ngày (chạy nền sau khi mở app). */
export async function housekeeping() {
  await engine.ready();
  try {
    const p = db().prepare('SELECT id FROM profiles LIMIT 1').get() as { id: number } | undefined;
    if (p) {
      await attachments.cleanupOrphanAttachments({ db: db(), userId: p.id, files: engine.browserFiles });
      db().transaction(() => auth.upgradeSuggestedCategories(db(), p.id))();
      await engine.autoSnapshotIfNeeded();
      await engine.persist();
    }
  } catch (e) {
    console.error('[housekeeping]', (e as Error).message);
  }
}
