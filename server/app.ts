import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { config } from './config.js';
import type { Ctx } from './context.js';
import { AppError, badRequest } from './lib/errors.js';
import { hourVN, todayVN } from './lib/dates.js';
import type { Store } from './store.js';
import { diskFileStore } from './fileStore.js';
import * as accounts from './services/accounts.js';
import * as assistant from './services/assistant.js';
import * as attachments from './services/attachments.js';
import * as auth from './services/auth.js';
import * as backup from './services/backup.js';
import * as budgets from './services/budgets.js';
import * as categories from './services/categories.js';
import * as debts from './services/debts.js';
import * as demo from './services/demo.js';
import * as io from './services/importExport.js';
import * as notifications from './services/notifications.js';
import * as recurring from './services/recurring.js';
import * as reports from './services/reports.js';
import * as savings from './services/savings.js';
import * as tx from './services/transactions.js';

const COOKIE = 'mmc_session';

type Handler = (req: Request, res: Response, ctx: Ctx) => unknown | Promise<unknown>;

export function createApp(store: Store, opts: { serveStatic?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 10 } });
  const uploadBig = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 1 } });

  const setCookie = (res: Response, token: string) =>
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/', maxAge: 7 * 86400000 });

  // Chống CSRF: mọi request thay đổi dữ liệu phải có header tùy chỉnh (trình duyệt không tự gửi cross-site).
  app.use('/api', (req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-mmc-client') !== '1') {
      return next(new AppError(403, 'Yêu cầu không hợp lệ', 'CSRF'));
    }
    next();
  });

  const r = express.Router();
  const files = diskFileStore(store.dataDir);

  const pub = (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve()
      .then(() => fn(req, res))
      .then((out) => {
        if (out !== undefined && !res.headersSent) res.json(out);
      })
      .catch(next);
  };
  const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve()
      .then(() => {
        const userId = auth.validateSession(store.db, req.cookies?.[COOKIE]);
        return fn(req, res, { db: store.db, userId, files });
      })
      .then((out) => {
        if (out !== undefined && !res.headersSent) res.json(out);
      })
      .catch(next);
  };
  const id = (req: Request, key = 'id') => {
    const n = Number(req.params[key]);
    if (!Number.isInteger(n) || n <= 0) throw badRequest('Mã không hợp lệ');
    return n;
  };
  const qNum = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v));
  const qStr = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined);
  const range = (req: Request) => {
    const rr = reports.resolveRange(qStr(req.query.period), qStr(req.query.from), qStr(req.query.to));
    return { ...rr, account_id: qNum(req.query.account_id), category_id: qNum(req.query.category_id) };
  };
  const sendFile = (res: Response, buf: Uint8Array, name: string, type: string) => {
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.send(Buffer.from(buf));
  };
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const sendSheet = async (res: Response, sheets: io.Sheet[], base: string, format: unknown) => {
    if (format === 'csv') sendFile(res, io.toCsv(sheets[0]), `${base}.csv`, 'text/csv; charset=utf-8');
    else sendFile(res, await io.toXlsx(sheets), `${base}.xlsx`, XLSX);
  };

  // ---------- Auth ----------
  r.get(
    '/auth/status',
    pub((req) => {
      const profile = auth.getProfile(store.db);
      if (!profile) return { initialized: false, authenticated: false };
      try {
        const userId = auth.validateSession(store.db, req.cookies?.[COOKIE], false);
        return {
          initialized: true,
          authenticated: true,
          profile,
          settings: auth.getAllSettings(store.db, userId),
          today: todayVN(),
          hour: hourVN(),
        };
      } catch (e) {
        return { initialized: true, authenticated: false, locked: (e as AppError).code === 'LOCKED', display_name: profile.display_name };
      }
    }),
  );
  r.post(
    '/auth/setup',
    pub((req, res) => {
      const { token } = auth.setupApp(store.db, req.body);
      setCookie(res, token);
      return { ok: true };
    }),
  );
  r.post(
    '/auth/login',
    pub((req, res) => {
      const { token } = auth.login(store.db, req.body?.password);
      setCookie(res, token);
      return { ok: true };
    }),
  );
  r.post(
    '/auth/logout',
    pub((req, res) => {
      auth.destroySession(store.db, req.cookies?.[COOKIE]);
      res.clearCookie(COOKIE, { path: '/' });
      return { ok: true };
    }),
  );
  r.post(
    '/auth/change-password',
    h((req, res, ctx) => {
      auth.changePassword(ctx.db, ctx.userId, req.body?.old_password, req.body?.new_password);
      const { token } = auth.login(ctx.db, req.body?.new_password);
      setCookie(res, token);
      return { ok: true };
    }),
  );
  r.get('/auth/ping', h(() => ({ ok: true })));

  // ---------- Profile & settings ----------
  r.get('/settings', h((_req, _res, ctx) => ({ profile: auth.getProfile(ctx.db), settings: auth.getAllSettings(ctx.db, ctx.userId), has_demo: demo.hasDemo(ctx) })));
  r.put(
    '/settings',
    h((req, _res, ctx) => {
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
    }),
  );

  // ---------- Accounts ----------
  r.get('/accounts', h((req, _res, ctx) => accounts.listAccounts(ctx, { includeInactive: req.query.all === '1' })));
  r.post('/accounts', h((req, _res, ctx) => accounts.createAccount(ctx, req.body)));
  r.get('/accounts/:id', h((req, _res, ctx) => accounts.getAccount(ctx, id(req))));
  r.post('/accounts/:id/adjust', h((req, _res, ctx) => accounts.adjustBalance(ctx, id(req), req.body ?? {}, tx.createTransaction)));
  r.put('/accounts/:id', h((req, _res, ctx) => accounts.updateAccount(ctx, id(req), req.body)));
  r.delete('/accounts/:id', h((req, _res, ctx) => (accounts.deleteAccount(ctx, id(req)), { ok: true })));

  // ---------- Categories ----------
  r.get('/categories', h((req, _res, ctx) => categories.listCategories(ctx, { includeArchived: req.query.all === '1' })));
  r.post('/categories/suggested', h((_req, _res, ctx) => ({ added: ctx.db.transaction(() => auth.addSuggestedCategories(ctx.db, ctx.userId))() })));
  r.post('/categories', h((req, _res, ctx) => categories.createCategory(ctx, req.body)));
  r.put('/categories/:id', h((req, _res, ctx) => categories.updateCategory(ctx, id(req), req.body)));
  r.delete('/categories/:id', h((req, _res, ctx) => (categories.deleteCategory(ctx, id(req)), { ok: true })));

  // ---------- Transactions ----------
  const txFilters = (req: Request): tx.TxFilters => ({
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
  r.get('/transactions', h((req, _res, ctx) => tx.listTransactions(ctx, txFilters(req))));
  r.get('/transactions/export', h(async (req, res, ctx) => sendSheet(res, [io.transactionsSheet(ctx, txFilters(req))], `giao-dich-${todayVN()}`, req.query.format)));
  r.post('/transactions', h((req, _res, ctx) => tx.createTransaction(ctx, req.body)));
  r.post('/transactions/bulk-delete', h((req, _res, ctx) => tx.bulkDeleteTransactions(ctx, (req.body?.ids ?? []).map(Number))));
  r.get('/transactions/:id', h((req, _res, ctx) => tx.getTransaction(ctx, id(req))));
  r.put('/transactions/:id', h((req, _res, ctx) => tx.updateTransaction(ctx, id(req), req.body)));
  r.delete('/transactions/:id', h((req, _res, ctx) => (tx.deleteTransaction(ctx, id(req)), { ok: true })));

  // ---------- Attachments ----------
  r.post(
    '/attachments',
    upload.array('files', 10),
    h((req, _res, ctx) => {
      const uploaded = (req.files as Express.Multer.File[]) ?? [];
      if (!uploaded.length) throw badRequest('Chưa chọn tệp');
      return Promise.all(uploaded.map((f) => attachments.saveAttachment(ctx, f)));
    }),
  );
  r.get(
    '/attachments/:id',
    h(async (req, res, ctx) => {
      const f = await attachments.getAttachmentFile(ctx, id(req));
      res.setHeader('Content-Type', f.mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name)}`);
      res.send(Buffer.from(f.data));
    }),
  );

  // ---------- Budgets ----------
  r.get('/budgets', h((req, _res, ctx) => budgets.budgetSummary(ctx, qStr(req.query.month) ?? todayVN().slice(0, 7))));
  r.post('/budgets', h((req, _res, ctx) => ({ id: budgets.createBudget(ctx, req.body) })));
  r.post('/budgets/copy-previous', h((req, _res, ctx) => budgets.copyPreviousMonth(ctx, String(req.body?.month ?? todayVN().slice(0, 7)))));
  r.get('/budgets/export', h(async (req, res, ctx) => sendSheet(res, [io.budgetsSheet(ctx, qStr(req.query.month) ?? todayVN().slice(0, 7))], `ngan-sach-${qStr(req.query.month) ?? todayVN().slice(0, 7)}`, req.query.format)));
  r.put('/budgets/:id', h((req, _res, ctx) => (budgets.updateBudget(ctx, id(req), req.body), { ok: true })));
  r.get('/budgets/:id/history', h((req, _res, ctx) => budgets.budgetHistory(ctx, id(req))));
  r.delete('/budgets/:id', h((req, _res, ctx) => (budgets.deleteBudget(ctx, id(req)), { ok: true })));

  // ---------- Savings ----------
  r.get('/savings', h((_req, _res, ctx) => savings.listGoals(ctx)));
  r.post('/savings', h((req, _res, ctx) => ({ id: savings.createGoal(ctx, req.body) })));
  r.get('/savings/:id', h((req, _res, ctx) => savings.getGoal(ctx, id(req))));
  r.put('/savings/:id', h((req, _res, ctx) => (savings.updateGoal(ctx, id(req), req.body), { ok: true })));
  r.post('/savings/:id/include', h((req, _res, ctx) => (savings.setGoalInclude(ctx, id(req), req.body?.include), { ok: true })));
  r.post('/savings/:id/status', h((req, _res, ctx) => (savings.setGoalStatus(ctx, id(req), req.body?.status), { ok: true })));
  r.delete('/savings/:id', h((req, _res, ctx) => (savings.deleteGoal(ctx, id(req)), { ok: true })));
  r.post('/savings/:id/contributions', h((req, _res, ctx) => ({ id: savings.addContribution(ctx, id(req), req.body) })));
  r.delete('/savings/:id/contributions/:cid', h((req, _res, ctx) => (savings.deleteContribution(ctx, id(req), id(req, 'cid')), { ok: true })));

  // ---------- Debts ----------
  r.get('/debts', h((req, _res, ctx) => ({ items: debts.listDebts(ctx, { type: qStr(req.query.type), status: qStr(req.query.status) }), totals: debts.debtTotals(ctx) })));
  r.get('/debts/export', h(async (req, res, ctx) => sendSheet(res, [io.debtsSheet(ctx)], `cong-no-${todayVN()}`, req.query.format)));
  r.post('/debts', h((req, _res, ctx) => ({ id: debts.createDebt(ctx, req.body) })));
  r.get('/debts/:id', h((req, _res, ctx) => debts.getDebt(ctx, id(req))));
  r.put('/debts/:id', h((req, _res, ctx) => (debts.updateDebt(ctx, id(req), req.body), { ok: true })));
  r.post('/debts/:id/include', h((req, _res, ctx) => (debts.setDebtInclude(ctx, id(req), req.body?.include), { ok: true })));
  r.post('/debts/:id/status', h((req, _res, ctx) => (debts.setDebtStatus(ctx, id(req), req.body?.status), { ok: true })));
  r.delete('/debts/:id', h((req, _res, ctx) => (debts.deleteDebt(ctx, id(req)), { ok: true })));
  r.post('/debts/:id/payments', h((req, _res, ctx) => ({ id: debts.addPayment(ctx, id(req), req.body) })));
  r.delete('/debts/:id/payments/:pid', h((req, _res, ctx) => (debts.deletePayment(ctx, id(req), id(req, 'pid')), { ok: true })));

  // ---------- Recurring ----------
  r.get('/recurring', h((_req, _res, ctx) => recurring.listRecurring(ctx)));
  r.post('/recurring', h((req, _res, ctx) => ({ id: recurring.createRecurring(ctx, req.body) })));
  r.put('/recurring/:id', h((req, _res, ctx) => (recurring.updateRecurring(ctx, id(req), req.body), { ok: true })));
  r.delete('/recurring/:id', h((req, _res, ctx) => (recurring.deleteRecurring(ctx, id(req)), { ok: true })));
  r.post('/recurring/:id/confirm', h((req, _res, ctx) => recurring.confirmRecurring(ctx, id(req), req.body)));
  r.post('/recurring/:id/skip', h((req, _res, ctx) => recurring.skipRecurring(ctx, id(req))));

  // ---------- Notifications ----------
  r.get('/notifications', h((_req, _res, ctx) => notifications.listNotifications(ctx)));
  r.post('/notifications/read', h((req, _res, ctx) => (notifications.markRead(ctx, req.body?.id ? Number(req.body.id) : undefined), { ok: true })));

  // ---------- Dashboard & reports ----------
  r.get('/dashboard', h((req, _res, ctx) => ({ ...reports.dashboard(ctx, range(req)), label: range(req).label })));
  r.get(
    '/reports',
    h((req, _res, ctx) => {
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
    }),
  );
  r.get('/reports/net-worth', h((_req, _res, ctx) => reports.netWorth(ctx)));
  r.get('/reports/accounts', h((req, _res, ctx) => { const f = range(req); return { range: f, items: reports.byAccount(ctx, f) }; }));
  r.get('/reports/account/:id', h((req, _res, ctx) => reports.accountReport(ctx, id(req), range(req))));
  r.get('/reports/counterparty', h((req, _res, ctx) => { const f = range(req); return { range: f, items: reports.byCounterparty(ctx, f) }; }));
  r.get('/reports/compare', h((req, _res, ctx) => reports.compareMonths(ctx, qStr(req.query.month) ?? todayVN().slice(0, 7), { account_id: qNum(req.query.account_id) })));
  r.get('/reports/budget', h((req, _res, ctx) => budgets.budgetSummary(ctx, qStr(req.query.month) ?? todayVN().slice(0, 7))));
  r.get('/reports/savings', h((_req, _res, ctx) => reports.savingsReport(ctx)));
  r.get('/reports/debts', h((_req, _res, ctx) => reports.debtReport(ctx)));
  r.get('/reports/recap', h((req, _res, ctx) => reports.monthlyRecap(ctx, qStr(req.query.month) ?? todayVN().slice(0, 7))));
  r.get(
    '/reports/export',
    h(async (req, res, ctx) => {
      const f = range(req);
      return sendSheet(res, io.reportSheets(ctx, f.from, f.to), `bao-cao-${f.from}-${f.to}`, req.query.format);
    }),
  );

  // ---------- Assistant ----------
  r.get('/assistant/suggestions', h(() => assistant.SUGGESTED_QUESTIONS));
  r.post('/assistant/ask', h((req, _res, ctx) => assistant.ask(ctx, String(req.body?.question ?? '').slice(0, 300))));

  // ---------- Import / Export ----------
  r.get('/import/template', h(async (req, res) => (req.query.format === 'csv' ? sendFile(res, io.templateCsv(), 'mau-import-giao-dich.csv', 'text/csv; charset=utf-8') : sendFile(res, await io.templateXlsx(), 'mau-import-giao-dich.xlsx', XLSX))));
  r.post(
    '/import/parse',
    upload.single('file'),
    h(async (req) => {
      if (!req.file) throw badRequest('Chưa chọn file');
      return io.parseImportFile(req.file);
    }),
  );
  r.post('/import/validate', h((req, _res, ctx) => io.validateImport(ctx, req.body)));
  r.post('/import/commit', h((req, _res, ctx) => io.commitImport(ctx, req.body)));
  r.post('/import/undo', h((req, _res, ctx) => io.undoImport(ctx, String(req.body?.batch_id ?? ''))));
  r.get('/export/categories', h(async (req, res, ctx) => sendSheet(res, [io.categoriesSheet(ctx)], 'danh-muc', req.query.format)));
  r.get('/export/accounts', h(async (req, res, ctx) => sendSheet(res, [io.accountsSheet(ctx)], 'tai-khoan', req.query.format)));
  r.get(
    '/export/all.json',
    h((_req, res) => {
      sendFile(res, Buffer.from(JSON.stringify(backup.exportAllJson(store), null, 2)), `my-money-cafe-du-lieu-${todayVN()}.json`, 'application/json');
    }),
  );
  r.get(
    '/export/all.xlsx',
    h(async (_req, res, ctx) => {
      const month = todayVN().slice(0, 7);
      sendFile(res, await io.toXlsx([io.transactionsSheet(ctx, {}), io.accountsSheet(ctx), io.categoriesSheet(ctx), io.budgetsSheet(ctx, month), io.debtsSheet(ctx)]), `my-money-cafe-toan-bo-${todayVN()}.xlsx`, XLSX);
    }),
  );

  // ---------- Backup / restore ----------
  r.get('/backup', h(() => backup.listBackups(store)));
  r.post('/backup', h(async () => backup.createBackup(store, 'manual').then((b) => ({ name: b.name, size: b.size }))));
  r.get(
    '/backup/:name',
    h((req, res) => {
      res.download(backup.backupPath(store, String(req.params.name)));
    }),
  );
  r.post(
    '/backup/restore',
    uploadBig.single('file'),
    h(async (req) => {
      if (req.body?.confirm !== 'KHOI PHUC') throw badRequest('Cần gõ "KHOI PHUC" để xác nhận ghi đè dữ liệu');
      if (!req.file) throw badRequest('Chưa chọn file sao lưu');
      return backup.restoreBackup(store, req.file);
    }),
  );
  r.post(
    '/backup/restore-local',
    h(async (req) => {
      if (req.body?.confirm !== 'KHOI PHUC') throw badRequest('Cần gõ "KHOI PHUC" để xác nhận ghi đè dữ liệu');
      const file = backup.backupPath(store, String(req.body?.name ?? ''));
      return backup.restoreBackup(store, { buffer: fs.readFileSync(file), originalname: path.basename(file) });
    }),
  );

  // ---------- Demo ----------
  r.post('/demo/seed', h((_req, _res, ctx) => (demo.seedDemo(ctx), { ok: true })));
  r.post('/demo/clear', h((req, _res, ctx) => {
    if (req.body?.confirm !== true) throw badRequest('Cần xác nhận trước khi xóa dữ liệu DEMO');
    return demo.clearDemo(ctx);
  }));

  app.use('/api', r);
  app.use('/api', (_req, _res, next) => next(new AppError(404, 'API không tồn tại', 'NOT_FOUND')));

  if (opts.serveStatic && fs.existsSync(opts.serveStatic)) {
    app.use(express.static(opts.serveStatic, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(opts.serveStatic!, 'index.html')));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return res.status(400).json({ error: first?.message ?? 'Dữ liệu không hợp lệ', code: 'VALIDATION', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `Tệp quá lớn (tối đa ${config.maxUploadMb}MB)` : err.message, code: 'UPLOAD' });
    }
    const msg = (err as Error)?.message ?? String(err);
    if (/FOREIGN KEY|CHECK constraint|UNIQUE constraint/.test(msg)) return res.status(400).json({ error: 'Dữ liệu vi phạm ràng buộc: ' + msg, code: 'CONSTRAINT' });
    // Không ghi chi tiết dữ liệu tài chính vào log, chỉ ghi thông báo lỗi.
    console.error('[error]', msg);
    res.status(500).json({ error: 'Lỗi hệ thống, vui lòng thử lại', code: 'INTERNAL' });
  });

  return app;
}
