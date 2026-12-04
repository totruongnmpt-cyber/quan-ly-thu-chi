-- MY MONEY CAFÉ - schema khởi tạo
-- Quy ước: tiền lưu INTEGER (đồng VND), ngày giao dịch TEXT 'YYYY-MM-DD' theo giờ Việt Nam,
-- timestamp hệ thống TEXT ISO-8601 UTC.

CREATE TABLE profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  preferred_currency TEXT NOT NULL DEFAULT 'VND',
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,               -- sha256(token), không lưu token gốc
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('CASH','BANK','EWALLET','SAVINGS','OTHER')),
  opening_balance INTEGER NOT NULL DEFAULT 0,
  opening_date TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'wallet',
  color TEXT NOT NULL DEFAULT '#245B45',
  note TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_accounts_user ON accounts(user_id);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('INCOME','EXPENSE')),
  parent_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  icon TEXT NOT NULL DEFAULT 'circle',
  color TEXT NOT NULL DEFAULT '#795548',
  is_archived INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_categories_user ON categories(user_id, type);

CREATE TABLE attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_attachments_tx ON attachments(transaction_id);

CREATE TABLE debts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  debt_type TEXT NOT NULL CHECK (debt_type IN ('RECEIVABLE','PAYABLE')),
  person_name TEXT NOT NULL,
  principal_amount INTEGER NOT NULL CHECK (principal_amount > 0),
  start_date TEXT NOT NULL,
  due_date TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PAID','CANCELLED')),
  account_id INTEGER REFERENCES accounts(id),
  disbursement_transaction_id INTEGER,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE savings_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_amount INTEGER NOT NULL CHECK (target_amount > 0),
  current_amount INTEGER NOT NULL DEFAULT 0, -- cache, luôn đồng bộ từ savings_contributions
  start_date TEXT NOT NULL,
  target_date TEXT,
  icon TEXT NOT NULL DEFAULT 'piggy-bank',
  color TEXT NOT NULL DEFAULT '#C9A96E',
  image_url TEXT,
  account_id INTEGER REFERENCES accounts(id),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','COMPLETED')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE recurring_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('INCOME','EXPENSE')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  category_id INTEGER REFERENCES categories(id),
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  frequency TEXT NOT NULL CHECK (frequency IN ('DAILY','WEEKLY','MONTHLY','QUARTERLY','YEARLY')),
  anchor_day INTEGER,                 -- ngày gốc trong tháng để tránh trượt ngày 31
  next_due_date TEXT NOT NULL,
  end_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('INCOME','EXPENSE','TRANSFER','DEBT_IN','DEBT_OUT')),
  transaction_date TEXT NOT NULL,
  transaction_time TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  category_id INTEGER REFERENCES categories(id),
  transfer_to_account_id INTEGER REFERENCES accounts(id),
  title TEXT NOT NULL DEFAULT '',
  note TEXT,
  counterparty TEXT,
  attachment_id INTEGER,              -- ảnh đại diện (ảnh đầu tiên); danh sách đầy đủ ở attachments.transaction_id
  debt_id INTEGER REFERENCES debts(id),
  savings_goal_id INTEGER REFERENCES savings_goals(id),
  recurring_id INTEGER REFERENCES recurring_transactions(id),
  import_batch_id TEXT,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','CANCELLED')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK (
    (transaction_type = 'TRANSFER' AND transfer_to_account_id IS NOT NULL AND transfer_to_account_id <> account_id)
    OR (transaction_type <> 'TRANSFER' AND transfer_to_account_id IS NULL)
  )
);
CREATE INDEX idx_tx_user_date ON transactions(user_id, transaction_date);
CREATE INDEX idx_tx_account ON transactions(account_id);
CREATE INDEX idx_tx_to_account ON transactions(transfer_to_account_id);
CREATE INDEX idx_tx_category ON transactions(category_id);
CREATE INDEX idx_tx_debt ON transactions(debt_id);

CREATE TABLE budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  period_type TEXT NOT NULL DEFAULT 'MONTH' CHECK (period_type IN ('MONTH')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  amount_limit INTEGER NOT NULL CHECK (amount_limit >= 0),
  note TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, category_id, period_start)
);

CREATE TABLE budget_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  budget_id INTEGER NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  old_limit INTEGER,
  new_limit INTEGER NOT NULL,
  changed_at TEXT NOT NULL
);

CREATE TABLE savings_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  goal_id INTEGER NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'DEPOSIT' CHECK (kind IN ('DEPOSIT','WITHDRAW')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  contribution_date TEXT NOT NULL,
  account_id INTEGER REFERENCES accounts(id),
  transaction_id INTEGER REFERENCES transactions(id),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_contrib_goal ON savings_contributions(goal_id);

CREATE TABLE debt_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  payment_date TEXT NOT NULL,
  account_id INTEGER REFERENCES accounts(id),
  transaction_id INTEGER REFERENCES transactions(id),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_debt_payments_debt ON debt_payments(debt_id);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL,
  link TEXT,
  dedupe_key TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, dedupe_key)
);

CREATE TABLE app_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  setting_key TEXT NOT NULL,
  setting_value TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, setting_key)
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  action TEXT NOT NULL,
  before_data TEXT,
  after_data TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
