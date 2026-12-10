export type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'DEBT_IN' | 'DEBT_OUT';

export interface Account {
  id: number;
  name: string;
  account_type: 'CASH' | 'BANK' | 'EWALLET' | 'SAVINGS' | 'OTHER';
  opening_balance: number;
  opening_date: string;
  icon: string;
  color: string;
  note: string | null;
  is_active: number;
  is_demo: number;
  balance: number;
  tx_count: number;
}

export interface Category {
  id: number;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  parent_id: number | null;
  icon: string;
  color: string;
  is_archived: number;
  usage_count: number;
}

export interface Attachment {
  id: number;
  file_name: string;
  mime_type: string;
  file_size: number;
}

export interface Transaction {
  id: number;
  transaction_type: TxType;
  transaction_date: string;
  transaction_time: string | null;
  amount: number;
  account_id: number;
  account_name: string;
  account_color: string;
  category_id: number | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  transfer_to_account_id: number | null;
  transfer_to_account_name: string | null;
  title: string;
  note: string | null;
  counterparty: string | null;
  attachment_id: number | null;
  attachment_count: number;
  debt_id: number | null;
  savings_goal_id: number | null;
  recurring_id: number | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
}

export interface TxList {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
  sums: { income: number; expense: number; transfer: number };
}

export type BudgetLevel = 'OK' | 'WARNING' | 'DANGER' | 'OVER';
export interface Budget {
  id: number;
  category_id: number;
  category_name: string;
  category_icon: string;
  category_color: string;
  period_start: string;
  amount_limit: number;
  spent: number;
  remaining: number;
  pct: number | null;
  level: BudgetLevel;
  note: string | null;
}

export interface Goal {
  id: number;
  name: string;
  target_amount: number;
  current_amount: number;
  start_date: string;
  target_date: string | null;
  icon: string;
  color: string;
  account_id: number | null;
  account_name: string | null;
  note: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  progress: number | null;
  remaining: number;
  days_left: number | null;
  monthly_needed: number | null;
  is_demo: number;
  include_in_total: number;
}

export interface Debt {
  id: number;
  debt_type: 'RECEIVABLE' | 'PAYABLE';
  person_name: string;
  principal_amount: number;
  paid_amount: number;
  remaining: number;
  start_date: string;
  due_date: string | null;
  note: string | null;
  status: 'OPEN' | 'PAID' | 'CANCELLED';
  account_id: number | null;
  account_name: string | null;
  days_to_due: number | null;
  is_overdue: boolean;
  payment_count: number;
  is_demo: number;
  include_in_total: number;
  disbursement_transaction_id: number | null;
}

export interface Recurring {
  id: number;
  title: string;
  transaction_type: 'INCOME' | 'EXPENSE';
  amount: number;
  category_id: number;
  category_name: string;
  category_icon: string;
  category_color: string;
  account_id: number;
  account_name: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  next_due_date: string;
  end_date: string | null;
  is_active: number;
  note: string | null;
  is_due: boolean;
}

export interface CategoryBreakdown {
  total: number;
  items: { category_id: number; name: string; icon: string; color: string; amount: number; count: number; pct: number | null; children: { category_id: number; name: string; amount: number }[] }[];
}

export interface SeriesPoint {
  period: string;
  income: number;
  expense: number;
  net: number;
}

export interface Summary {
  income: number;
  expense: number;
  net: number;
  savings_rate: number | null;
  income_count: number;
  expense_count: number;
  tx_count: number;
}
