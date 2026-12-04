/** Đọc dữ liệu một người dùng cho trang Quản trị. Chỉ đọc, chạy trên bản sao trong bộ nhớ. */
import { BALANCE_AS_OF, VALID } from '../../server/services/ledger';
import type { LocalDb } from './sqlite';

export interface AdminAccount {
  id: number;
  name: string;
  account_type: string;
  is_active: number;
  balance: number;
}
export interface AdminTx {
  id: number;
  transaction_type: string;
  transaction_date: string;
  transaction_time: string | null;
  amount: number;
  title: string;
  note: string | null;
  counterparty: string | null;
  account_name: string | null;
  to_account_name: string | null;
  category: string | null;
}
export interface AdminView {
  accounts: AdminAccount[];
  totalAssets: number;
  income: number;
  expense: number;
  transactions: AdminTx[];
  months: string[];
}

export function readAdminView(db: LocalDb, month: string, today: string): AdminView {
  const accounts = db
    .prepare(`SELECT a.id, a.name, a.account_type, a.is_active, ${BALANCE_AS_OF} AS balance FROM accounts a ORDER BY a.is_active DESC, a.id`)
    .all({ asOf: today }) as unknown as AdminAccount[];
  const from = `${month}-01`;
  const to = `${month}-31`;
  const sums = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
              COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense
       FROM transactions t WHERE ${VALID} AND t.transaction_date BETWEEN :from AND :to`,
    )
    .get({ from, to }) as { income: number; expense: number };
  const transactions = db
    .prepare(
      `SELECT t.id, t.transaction_type, t.transaction_date, t.transaction_time, t.amount, t.title, t.note, t.counterparty,
              a.name AS account_name, ta.name AS to_account_name,
              CASE WHEN pc.name IS NOT NULL THEN pc.name || ' › ' || c.name ELSE c.name END AS category
       FROM transactions t
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN accounts ta ON ta.id = t.transfer_to_account_id
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories pc ON pc.id = c.parent_id
       WHERE ${VALID} AND t.transaction_date BETWEEN :from AND :to
       ORDER BY t.transaction_date DESC, t.transaction_time DESC, t.id DESC`,
    )
    .all({ from, to }) as unknown as AdminTx[];
  const months = (db.prepare(`SELECT DISTINCT substr(t.transaction_date,1,7) m FROM transactions t WHERE ${VALID} ORDER BY m DESC`).all() as { m: string }[]).map((r) => r.m);
  return { accounts, totalAssets: accounts.reduce((s, a) => s + Number(a.balance), 0), income: sums.income, expense: sums.expense, transactions, months };
}
