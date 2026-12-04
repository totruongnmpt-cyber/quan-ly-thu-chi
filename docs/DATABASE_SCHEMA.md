# Cấu trúc cơ sở dữ liệu

SQLite, file `data/my-money-cafe.db`. Định nghĩa đầy đủ: `database/migrations/001_init.sql`. Bảng `schema_migrations` do `server/db.ts` tạo để ghi các migration đã chạy.

Quy ước chung:
- Tiền: `INTEGER`, đơn vị đồng VND.
- Ngày nghiệp vụ: `TEXT 'YYYY-MM-DD'` theo giờ Việt Nam. Timestamp `created_at/updated_at`: ISO-8601 UTC.
- `is_demo = 1`: dữ liệu mẫu, xóa được bằng "Xóa DEMO".
- Mọi bảng nghiệp vụ có `user_id` → `profiles(id)`.

| Bảng | Mục đích | Cột / ràng buộc đáng chú ý |
|---|---|---|
| profiles | Người dùng | `password_hash` (scrypt), `timezone` mặc định Asia/Ho_Chi_Minh |
| sessions | Phiên đăng nhập | `id` = sha256(token), `last_seen_at` để tự khóa |
| accounts | Tài khoản tiền | `account_type` CASH/BANK/EWALLET/SAVINGS/OTHER; `opening_balance`, `opening_date`; số dư tính động, không lưu |
| categories | Danh mục thu/chi | `type` INCOME/EXPENSE; `parent_id` (tối đa 2 cấp); `is_archived` |
| transactions | Sổ giao dịch | `transaction_type` INCOME/EXPENSE/TRANSFER/DEBT_IN/DEBT_OUT; `amount > 0`; CHECK: TRANSFER phải có `transfer_to_account_id` khác `account_id`; `debt_id`, `savings_goal_id`, `recurring_id`, `import_batch_id`; xóa mềm `deleted_at` |
| attachments | Ảnh / PDF chứng từ | `transaction_id` (SET NULL khi xóa); `storage_path` tương đối trong `data/attachments` |
| budgets | Ngân sách tháng | `amount_limit >= 0`; UNIQUE(user, category, period_start) |
| budget_history | Lịch sử đổi hạn mức | `old_limit`, `new_limit`, `changed_at` |
| savings_goals | Mục tiêu tiết kiệm | `target_amount > 0`; `current_amount` là cache đồng bộ từ contributions; `status` ACTIVE/PAUSED/COMPLETED |
| savings_contributions | Góp / rút tiết kiệm | `kind` DEPOSIT/WITHDRAW; `transaction_id` nếu có tạo TRANSFER |
| debts | Công nợ | `debt_type` RECEIVABLE (người khác nợ mình) / PAYABLE (mình nợ); `status` OPEN/PAID/CANCELLED; `disbursement_transaction_id` |
| debt_payments | Thu / trả nợ từng lần | không vượt số còn lại; `transaction_id` DEBT_IN/DEBT_OUT |
| recurring_transactions | Giao dịch định kỳ | `frequency` DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY; `anchor_day` tránh trượt ngày 31; `next_due_date` |
| notifications | Thông báo | UNIQUE(user, `dedupe_key`) để không báo trùng |
| app_settings | Cài đặt | key/value: theme, dark_mode, auto_lock_minutes, hide_amounts, week_start, dashboard_period |
| audit_logs | Nhật ký thay đổi | `before_data` / `after_data` JSON |

## Chỉ mục

`transactions(user_id, transaction_date)`, `transactions(account_id)`, `(transfer_to_account_id)`, `(category_id)`, `(debt_id)`, `accounts(user_id)`, `categories(user_id, type)`, `attachments(transaction_id)`, `savings_contributions(goal_id)`, `debt_payments(debt_id)`, `audit_logs(entity_type, entity_id)`.

## Công thức số dư

```
Số dư(tài khoản, đến ngày D) = opening_balance
  + Σ INCOME + Σ DEBT_IN + Σ TRANSFER đến (to_account)
  − Σ EXPENSE − Σ DEBT_OUT − Σ TRANSFER đi (account)
  (chỉ giao dịch hợp lệ, transaction_date <= D)
```

Thu nhập / chi tiêu trong báo cáo chỉ tính INCOME / EXPENSE.

## Thêm migration mới

Tạo `database/migrations/002_ten.sql`. Khi khởi động, các file chưa có trong `schema_migrations` sẽ chạy theo thứ tự tên file trong một transaction.
