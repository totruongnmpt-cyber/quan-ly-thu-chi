import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { formatDateVN, isValidDate, ymd } from '../lib/dates.js';
import { badRequest } from '../lib/errors.js';
import { MAX_AMOUNT, parseMoneyString } from '../lib/money.js';
import { listAccounts } from './accounts.js';
import { listBudgets } from './budgets.js';
import { listCategories } from './categories.js';
import { listDebts } from './debts.js';
import { byCategory, series, summary } from './reports.js';
import { insertTx, listTransactions, validateTxBusiness, type TxFilters, type TxType } from './transactions.js';

// ---------- Tiện ích chung ----------
export const TYPE_LABEL: Record<string, string> = {
  INCOME: 'Thu',
  EXPENSE: 'Chi',
  TRANSFER: 'Chuyển tiền',
  DEBT_IN: 'Công nợ - tiền vào',
  DEBT_OUT: 'Công nợ - tiền ra',
};
const ACCOUNT_TYPE_LABEL: Record<string, string> = { CASH: 'Tiền mặt', BANK: 'Ngân hàng', EWALLET: 'Ví điện tử', SAVINGS: 'Tiết kiệm', OTHER: 'Khác' };

const norm = (s: unknown) =>
  String(s ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

export interface Sheet {
  name: string;
  columns: { header: string; key: string; width?: number; money?: boolean; date?: boolean }[];
  rows: Record<string, unknown>[];
}

const loadExcel = async () => ((await import('exceljs')) as any).default ?? (await import('exceljs'));
const utf8 = (s: string) => new TextEncoder().encode(s);

export async function toXlsx(sheets: Sheet[]): Promise<Uint8Array> {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Quản lý thu chi';
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.columns = s.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16 }));
    for (const r of s.rows) {
      const row: Record<string, unknown> = { ...r };
      for (const c of s.columns) {
        // Ngày xuất dạng Date thật để Excel lọc/sắp xếp đúng; tiền là số nguyên.
        if (c.date && typeof row[c.key] === 'string' && isValidDate(row[c.key])) {
          const [y, m, d] = (row[c.key] as string).split('-').map(Number);
          row[c.key] = new Date(Date.UTC(y, m - 1, d));
        }
      }
      ws.addRow(row);
    }
    s.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      if (c.money) col.numFmt = '#,##0';
      if (c.date) col.numFmt = 'dd/mm/yyyy';
    });
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF245B45' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  // chống CSV injection khi mở bằng Excel
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV UTF-8 có BOM để Excel đọc đúng tiếng Việt; ngày dd/MM/yyyy; tiền là số nguyên không phân cách. */
export function toCsv(sheet: Sheet): Uint8Array {
  const lines = [sheet.columns.map((c) => csvCell(c.header)).join(',')];
  for (const r of sheet.rows) {
    lines.push(
      sheet.columns
        .map((c) => {
          const v = r[c.key];
          if (c.date && typeof v === 'string' && isValidDate(v)) return formatDateVN(v);
          return csvCell(v);
        })
        .join(','),
    );
  }
  return utf8('﻿' + lines.join('\r\n'));
}

// ---------- Export ----------
const TX_COLUMNS: Sheet['columns'] = [
  { header: 'Ngày', key: 'date', width: 12, date: true },
  { header: 'Giờ', key: 'time', width: 8 },
  { header: 'Loại', key: 'type', width: 14 },
  { header: 'Nội dung', key: 'title', width: 32 },
  { header: 'Danh mục', key: 'category', width: 22 },
  { header: 'Tài khoản', key: 'account', width: 18 },
  { header: 'Tài khoản nhận', key: 'to_account', width: 18 },
  { header: 'Số tiền', key: 'amount', width: 16, money: true },
  { header: 'Đối tượng', key: 'counterparty', width: 18 },
  { header: 'Ghi chú', key: 'note', width: 32 },
];

export function transactionsSheet(ctx: Ctx, f: TxFilters): Sheet {
  const { items } = listTransactions(ctx, { ...f, page: 1, page_size: 500 });
  let all = items;
  // lấy toàn bộ (phân trang 500/lần)
  for (let page = 2; all.length % 500 === 0 && all.length > 0; page++) {
    const more = listTransactions(ctx, { ...f, page, page_size: 500 }).items;
    if (!more.length) break;
    all = all.concat(more);
  }
  return {
    name: 'Giao dịch',
    columns: TX_COLUMNS,
    rows: all.map((t) => ({
      date: t.transaction_date,
      time: t.transaction_time ?? '',
      type: TYPE_LABEL[t.transaction_type],
      title: t.title,
      category: t.category_name ?? '',
      account: t.account_name,
      to_account: t.transfer_to_account_name ?? '',
      amount: t.amount,
      counterparty: t.counterparty ?? '',
      note: t.note ?? '',
    })),
  };
}

export function categoriesSheet(ctx: Ctx): Sheet {
  const cats = listCategories(ctx, { includeArchived: true });
  const byId = new Map(cats.map((c) => [c.id, c.name]));
  return {
    name: 'Danh mục',
    columns: [
      { header: 'Tên danh mục', key: 'name', width: 26 },
      { header: 'Loại', key: 'type', width: 8 },
      { header: 'Danh mục cha', key: 'parent', width: 22 },
      { header: 'Trạng thái', key: 'status', width: 12 },
      { header: 'Số giao dịch', key: 'usage', width: 12 },
    ],
    rows: cats.map((c) => ({
      name: c.name,
      type: c.type === 'INCOME' ? 'Thu' : 'Chi',
      parent: c.parent_id ? byId.get(c.parent_id) : '',
      status: c.is_archived ? 'Đã ẩn' : 'Đang dùng',
      usage: c.usage_count,
    })),
  };
}

export function accountsSheet(ctx: Ctx): Sheet {
  return {
    name: 'Tài khoản',
    columns: [
      { header: 'Tên tài khoản', key: 'name', width: 24 },
      { header: 'Loại', key: 'type', width: 14 },
      { header: 'Số dư đầu kỳ', key: 'opening', width: 16, money: true },
      { header: 'Ngày bắt đầu theo dõi', key: 'opening_date', width: 14, date: true },
      { header: 'Số dư hiện tại', key: 'balance', width: 16, money: true },
      { header: 'Trạng thái', key: 'status', width: 14 },
      { header: 'Ghi chú', key: 'note', width: 30 },
    ],
    rows: listAccounts(ctx, { includeInactive: true }).map((a) => ({
      name: a.name,
      type: ACCOUNT_TYPE_LABEL[a.account_type],
      opening: a.opening_balance,
      opening_date: a.opening_date,
      balance: a.balance,
      status: a.is_active ? 'Đang dùng' : 'Ngừng sử dụng',
      note: a.note ?? '',
    })),
  };
}

export function budgetsSheet(ctx: Ctx, month: string): Sheet {
  return {
    name: `Ngân sách ${month}`,
    columns: [
      { header: 'Tháng', key: 'month', width: 10 },
      { header: 'Danh mục', key: 'category', width: 24 },
      { header: 'Hạn mức', key: 'limit', width: 16, money: true },
      { header: 'Đã chi', key: 'spent', width: 16, money: true },
      { header: 'Còn lại', key: 'remaining', width: 16, money: true },
      { header: '% sử dụng', key: 'pct', width: 10 },
    ],
    rows: listBudgets(ctx, month).map((b) => ({
      month,
      category: b.category_name,
      limit: b.amount_limit,
      spent: b.spent,
      remaining: b.remaining,
      pct: b.pct ?? '',
    })),
  };
}

export function debtsSheet(ctx: Ctx): Sheet {
  const ST: Record<string, string> = { OPEN: 'Đang mở', PAID: 'Đã tất toán', CANCELLED: 'Đã hủy' };
  return {
    name: 'Công nợ',
    columns: [
      { header: 'Loại', key: 'type', width: 16 },
      { header: 'Đối tượng', key: 'person', width: 20 },
      { header: 'Số tiền gốc', key: 'principal', width: 16, money: true },
      { header: 'Đã thanh toán', key: 'paid', width: 16, money: true },
      { header: 'Còn lại', key: 'remaining', width: 16, money: true },
      { header: 'Ngày phát sinh', key: 'start', width: 14, date: true },
      { header: 'Hạn thanh toán', key: 'due', width: 14, date: true },
      { header: 'Trạng thái', key: 'status', width: 14 },
      { header: 'Ghi chú', key: 'note', width: 30 },
    ],
    rows: listDebts(ctx).map((d) => ({
      type: d.debt_type === 'RECEIVABLE' ? 'Người khác nợ mình' : 'Mình nợ người khác',
      person: d.person_name,
      principal: d.principal_amount,
      paid: d.paid_amount,
      remaining: d.remaining,
      start: d.start_date,
      due: d.due_date ?? '',
      status: ST[d.status],
      note: d.note ?? '',
    })),
  };
}

export function reportSheets(ctx: Ctx, from: string, to: string): Sheet[] {
  const s = summary(ctx, { from, to });
  const exp = byCategory(ctx, 'EXPENSE', { from, to });
  const inc = byCategory(ctx, 'INCOME', { from, to });
  const months = series(ctx, { from, to }, 'month');
  return [
    {
      name: 'Tổng hợp',
      columns: [
        { header: 'Chỉ tiêu', key: 'k', width: 28 },
        { header: 'Giá trị', key: 'v', width: 18, money: true },
        { header: 'Ghi chú / cách tính', key: 'n', width: 50 },
      ],
      rows: [
        { k: 'Kỳ báo cáo', v: null, n: `${formatDateVN(from)} - ${formatDateVN(to)}` },
        { k: 'Tổng thu (đ)', v: s.income, n: 'Tổng giao dịch Thu hợp lệ, không gồm chuyển tiền & công nợ' },
        { k: 'Tổng chi (đ)', v: s.expense, n: 'Tổng giao dịch Chi hợp lệ, không gồm chuyển tiền & công nợ' },
        { k: 'Dòng tiền ròng (đ)', v: s.net, n: 'Thu - Chi' },
        { k: 'Tỷ lệ tiết kiệm (%)', v: s.savings_rate, n: '(Thu - Chi) / Thu × 100; trống nếu Thu = 0' },
      ],
    },
    {
      name: 'Chi theo danh mục',
      columns: [
        { header: 'Danh mục', key: 'name', width: 26 },
        { header: 'Số tiền (đ)', key: 'amount', width: 16, money: true },
        { header: 'Tỷ trọng (%)', key: 'pct', width: 12 },
        { header: 'Số giao dịch', key: 'count', width: 12 },
      ],
      rows: exp.items,
    },
    {
      name: 'Thu theo nguồn',
      columns: [
        { header: 'Nguồn thu', key: 'name', width: 26 },
        { header: 'Số tiền (đ)', key: 'amount', width: 16, money: true },
        { header: 'Tỷ trọng (%)', key: 'pct', width: 12 },
        { header: 'Số giao dịch', key: 'count', width: 12 },
      ],
      rows: inc.items,
    },
    {
      name: 'Theo tháng',
      columns: [
        { header: 'Tháng', key: 'period', width: 10 },
        { header: 'Thu (đ)', key: 'income', width: 16, money: true },
        { header: 'Chi (đ)', key: 'expense', width: 16, money: true },
        { header: 'Ròng (đ)', key: 'net', width: 16, money: true },
      ],
      rows: months,
    },
    transactionsSheet(ctx, { from, to }),
  ];
}

// ---------- Import ----------
export const IMPORT_FIELDS = [
  { key: 'date', label: 'Ngày', required: true },
  { key: 'type', label: 'Loại (Thu/Chi/Chuyển tiền)', required: false },
  { key: 'amount', label: 'Số tiền', required: true },
  { key: 'title', label: 'Nội dung', required: false },
  { key: 'category', label: 'Danh mục', required: false },
  { key: 'account', label: 'Tài khoản', required: false },
  { key: 'to_account', label: 'Tài khoản nhận', required: false },
  { key: 'counterparty', label: 'Đối tượng', required: false },
  { key: 'note', label: 'Ghi chú', required: false },
] as const;

export async function templateXlsx(): Promise<Uint8Array> {
  return toXlsx([
    {
      name: 'Mau_import',
      columns: [
        { header: 'Ngày', key: 'date', width: 12 },
        { header: 'Loại', key: 'type', width: 12 },
        { header: 'Số tiền', key: 'amount', width: 14 },
        { header: 'Nội dung', key: 'title', width: 28 },
        { header: 'Danh mục', key: 'category', width: 20 },
        { header: 'Tài khoản', key: 'account', width: 16 },
        { header: 'Tài khoản nhận', key: 'to_account', width: 16 },
        { header: 'Đối tượng', key: 'counterparty', width: 16 },
        { header: 'Ghi chú', key: 'note', width: 24 },
      ],
      rows: [
        { date: '01/12/2026', type: 'Thu', amount: 15000000, title: 'Lương tháng 11', category: 'Lương', account: 'Tiền mặt' },
        { date: '02/12/2026', type: 'Chi', amount: 65000, title: 'Latte sáng', category: 'Cà phê & đồ uống', account: 'Tiền mặt' },
        { date: '03/12/2026', type: 'Chuyển tiền', amount: 2000000, title: 'Nạp ví', account: 'Tiền mặt', to_account: 'Ví điện tử' },
      ],
    },
  ]);
}

export function templateCsv(): Uint8Array {
  return utf8(
    '﻿Ngày,Loại,Số tiền,Nội dung,Danh mục,Tài khoản,Tài khoản nhận,Đối tượng,Ghi chú\r\n' +
      '01/12/2026,Thu,15000000,Lương tháng 11,Lương,Tiền mặt,,,\r\n' +
      '02/12/2026,Chi,65000,Latte sáng,Cà phê & đồ uống,Tiền mặt,,,\r\n',
  );
}

function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  const delim = (text.split(/\r?\n/)[0].match(/;/g)?.length ?? 0) > (text.split(/\r?\n/)[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Đọc file CSV/XLSX -> headers + rows (chuỗi). */
export async function parseImportFile(file: { originalname: string; buffer: Uint8Array }) {
  const name = file.originalname.toLowerCase();
  let table: string[][];
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    table = parseCsvText(new TextDecoder('utf-8').decode(file.buffer).replace(/^\uFEFF/, ''));
  } else if (name.endsWith('.xlsx')) {
    const ExcelJS = await loadExcel();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer.buffer.slice(file.buffer.byteOffset, file.buffer.byteOffset + file.buffer.byteLength) as any);
    const ws = wb.worksheets[0];
    if (!ws) throw badRequest('File Excel không có sheet nào');
    table = [];
    ws.eachRow({ includeEmpty: false }, (row: any) => {
      const vals: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) {
        const v = row.getCell(c).value as any;
        if (v instanceof Date) vals.push(ymd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate()));
        else if (v && typeof v === 'object' && 'result' in v) vals.push(String(v.result ?? ''));
        else if (v && typeof v === 'object' && 'richText' in v) vals.push(v.richText.map((t: any) => t.text).join(''));
        else if (v && typeof v === 'object' && 'text' in v) vals.push(String(v.text));
        else vals.push(v === null || v === undefined ? '' : String(v));
      }
      table.push(vals);
    });
  } else {
    throw badRequest('Chỉ hỗ trợ file .csv hoặc .xlsx');
  }
  if (table.length < 2) throw badRequest('File không có dữ liệu (cần dòng tiêu đề và ít nhất 1 dòng)');
  if (table.length > 5001) throw badRequest('Mỗi lần import tối đa 5.000 dòng');
  const headers = table[0].map((h, i) => h.trim() || `Cột ${i + 1}`);
  const rows = table.slice(1).map((r) => headers.map((_, i) => (r[i] ?? '').trim()));
  // gợi ý ánh xạ cột theo tên
  const guess: Record<string, number> = {};
  const hints: Record<string, string[]> = {
    date: ['ngay', 'date', 'thoi gian'],
    type: ['loai', 'type', 'kieu'],
    amount: ['so tien', 'amount', 'gia tri', 'tien'],
    title: ['noi dung', 'dien giai', 'mo ta', 'title', 'description'],
    category: ['danh muc', 'category', 'nhom'],
    account: ['tai khoan', 'account', 'vi'],
    to_account: ['tai khoan nhan', 'to account', 'den tai khoan'],
    counterparty: ['doi tuong', 'nguoi', 'counterparty'],
    note: ['ghi chu', 'note'],
  };
  const nh = headers.map(norm);
  for (const f of ['to_account', ...Object.keys(hints).filter((k) => k !== 'to_account')]) {
    const idx = nh.findIndex((h, i) => !Object.values(guess).includes(i) && hints[f].some((k) => h === k || h.startsWith(k)));
    if (idx >= 0) guess[f] = idx;
  }
  return { headers, rows, mapping: guess, total: rows.length };
}

function parseDateCell(s: string): string | null {
  const v = s.trim();
  if (isValidDate(v)) return v;
  let m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s.*)?$/);
  if (m) {
    const d = ymd(Number(m[3]), Number(m[2]), Number(m[1]));
    return isValidDate(d) ? d : null;
  }
  m = v.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  if (m) {
    const d = ymd(Number(m[1]), Number(m[2]), Number(m[3]));
    return isValidDate(d) ? d : null;
  }
  if (/^\d{5}$/.test(v)) {
    // số serial Excel
    const dt = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000);
    return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return null;
}

function parseType(s: string): TxType | null {
  const v = norm(s);
  if (!v) return null;
  if (['thu', 'income', 'thu nhap', 'in', '+'].includes(v)) return 'INCOME';
  if (['chi', 'expense', 'chi tieu', 'out', '-'].includes(v)) return 'EXPENSE';
  if (['chuyen', 'chuyen tien', 'transfer', 'chuyen khoan noi bo'].includes(v)) return 'TRANSFER';
  return null;
}

export interface ImportRowResult {
  row: number;
  ok: boolean;
  errors: string[];
  duplicate: boolean;
  data?: {
    transaction_type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    transaction_date: string;
    amount: number;
    account_id: number;
    account_name: string;
    category_id: number | null;
    category_name: string | null;
    transfer_to_account_id: number | null;
    title: string;
    counterparty: string | null;
    note: string | null;
  };
}

export interface ImportRequest {
  rows: string[][];
  mapping: Record<string, number | undefined>;
  default_account_id?: number;
}

export function validateImport(ctx: Ctx, req: ImportRequest): ImportRowResult[] {
  if (!Array.isArray(req.rows)) throw badRequest('Thiếu dữ liệu import');
  if (req.mapping.date === undefined || req.mapping.amount === undefined) throw badRequest('Cần ánh xạ tối thiểu cột Ngày và Số tiền');
  const accounts = listAccounts(ctx, { includeInactive: true });
  const cats = listCategories(ctx, { includeArchived: true });
  const accByName = new Map(accounts.map((a) => [norm(a.name), a]));
  const catByName = new Map<string, (typeof cats)[number]>();
  for (const c of cats) catByName.set(`${c.type}:${norm(c.name)}`, c);
  const seen = new Set<string>();
  const dupStmt = ctx.db.prepare(
    `SELECT 1 FROM transactions WHERE user_id=? AND deleted_at IS NULL AND transaction_date=? AND amount=? AND account_id=? AND transaction_type=? AND (title=? OR title='' OR ?='') LIMIT 1`,
  );
  const get = (r: string[], k: string) => (req.mapping[k] !== undefined ? (r[req.mapping[k] as number] ?? '').trim() : '');
  return req.rows.map((r, i) => {
    const errors: string[] = [];
    const date = parseDateCell(get(r, 'date'));
    if (!date) errors.push(`Ngày "${get(r, 'date')}" không hợp lệ (dùng dd/MM/yyyy)`);
    const rawAmount = parseMoneyString(get(r, 'amount'));
    let type = parseType(get(r, 'type'));
    if (get(r, 'type') && !type) errors.push(`Loại "${get(r, 'type')}" không hợp lệ (Thu/Chi/Chuyển tiền)`);
    if (rawAmount === null) errors.push(`Số tiền "${get(r, 'amount')}" không hợp lệ (phải là số nguyên đồng)`);
    else if (rawAmount === 0) errors.push('Số tiền phải khác 0');
    if (!type && rawAmount !== null) type = rawAmount < 0 ? 'EXPENSE' : 'INCOME';
    const amount = rawAmount !== null ? Math.abs(rawAmount) : 0;
    if (amount > MAX_AMOUNT) errors.push('Số tiền vượt giới hạn');
    const accName = get(r, 'account');
    const acc = accName ? accByName.get(norm(accName)) : accounts.find((a) => a.id === req.default_account_id);
    if (!acc) errors.push(accName ? `Không tìm thấy tài khoản "${accName}"` : 'Thiếu tài khoản (chọn tài khoản mặc định hoặc ánh xạ cột)');
    let category: (typeof cats)[number] | undefined;
    let toAcc: (typeof accounts)[number] | undefined;
    if (type === 'TRANSFER') {
      const toName = get(r, 'to_account');
      toAcc = toName ? accByName.get(norm(toName)) : undefined;
      if (!toAcc) errors.push(toName ? `Không tìm thấy tài khoản nhận "${toName}"` : 'Chuyển tiền cần cột Tài khoản nhận');
    } else if (type) {
      const catName = get(r, 'category');
      category = catName ? catByName.get(`${type}:${norm(catName)}`) : undefined;
      if (!category && catName) errors.push(`Không tìm thấy danh mục ${type === 'INCOME' ? 'thu' : 'chi'} "${catName}"`);
      if (!catName) {
        category = catByName.get(type === 'INCOME' ? 'INCOME:thu nhap khac' : 'EXPENSE:chi phi khac');
        if (!category) errors.push('Thiếu danh mục');
      }
    }
    if (!errors.length && date && type && acc) {
      try {
        validateTxBusiness(ctx, { transaction_type: type, transaction_date: date, account_id: acc.id, category_id: category?.id, transfer_to_account_id: toAcc?.id }, { allowInactive: true });
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    const title = get(r, 'title').slice(0, 200);
    let duplicate = false;
    if (!errors.length && date && type && acc) {
      const key = [date, amount, acc.id, type, norm(title)].join('|');
      duplicate = seen.has(key) || !!dupStmt.get(ctx.userId, date, amount, acc.id, type, title, title);
      seen.add(key);
    }
    return {
      row: i + 2,
      ok: errors.length === 0,
      errors,
      duplicate,
      data:
        errors.length === 0
          ? {
              transaction_type: type as 'INCOME' | 'EXPENSE' | 'TRANSFER',
              transaction_date: date!,
              amount,
              account_id: acc!.id,
              account_name: acc!.name,
              category_id: category?.id ?? null,
              category_name: category?.name ?? null,
              transfer_to_account_id: toAcc?.id ?? null,
              title,
              counterparty: get(r, 'counterparty') || null,
              note: get(r, 'note') || null,
            }
          : undefined,
    };
  });
}

/**
 * Ghi import trong MỘT transaction DB: hoặc ghi toàn bộ dòng hợp lệ đã chọn, hoặc không ghi gì.
 * - mode 'strict': có bất kỳ dòng lỗi -> từ chối toàn bộ.
 * - mode 'valid_only': chỉ ghi dòng hợp lệ, trả về danh sách dòng lỗi.
 */
export function commitImport(ctx: Ctx, req: ImportRequest & { mode?: 'strict' | 'valid_only'; skip_duplicates?: boolean }) {
  const results = validateImport(ctx, req);
  const invalid = results.filter((r) => !r.ok);
  if (req.mode !== 'valid_only' && invalid.length) {
    return { imported: 0, skipped_duplicates: 0, errors: invalid, batch_id: null, rejected: true };
  }
  const batchId = globalThis.crypto.randomUUID();
  let imported = 0;
  let skippedDup = 0;
  ctx.db.transaction(() => {
    for (const r of results) {
      if (!r.ok || !r.data) continue;
      if (r.duplicate && req.skip_duplicates !== false) {
        skippedDup++;
        continue;
      }
      insertTx(ctx, { ...r.data, import_batch_id: batchId });
      imported++;
    }
    audit(ctx.db, ctx.userId, 'import', null, 'commit', undefined, { batchId, imported, skippedDup, errors: invalid.length });
  })();
  return { imported, skipped_duplicates: skippedDup, errors: invalid, batch_id: batchId, rejected: false };
}

/** Hoàn tác một lần import (xóa mềm các giao dịch cùng batch). */
export function undoImport(ctx: Ctx, batchId: string) {
  const r = ctx.db
    .prepare(`UPDATE transactions SET deleted_at=?, updated_at=? WHERE user_id=? AND import_batch_id=? AND deleted_at IS NULL`)
    .run(new Date().toISOString(), new Date().toISOString(), ctx.userId, batchId);
  audit(ctx.db, ctx.userId, 'import', null, 'undo', undefined, { batchId, count: r.changes });
  return { removed: r.changes };
}
