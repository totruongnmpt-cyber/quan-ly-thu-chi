-- Tùy chọn tính từng khoản công nợ / mục tiêu tiết kiệm vào "Tổng tài sản".
-- Công nợ: mặc định tính (phải thu cộng, phải trả trừ). Tiết kiệm: mặc định không tính vì tiền thường đã nằm trong tài khoản.
ALTER TABLE debts ADD COLUMN include_in_total INTEGER NOT NULL DEFAULT 1;
ALTER TABLE savings_goals ADD COLUMN include_in_total INTEGER NOT NULL DEFAULT 0;
