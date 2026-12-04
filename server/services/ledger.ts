/**
 * Các biểu thức SQL dùng chung cho sổ cái.
 * Giao dịch hợp lệ: chưa xóa mềm và trạng thái CONFIRMED.
 *
 * Số dư = Số dư đầu kỳ + Thu + Chuyển vào + Tiền vào từ công nợ (DEBT_IN)
 *       - Chi - Chuyển ra - Tiền ra cho công nợ (DEBT_OUT)
 * Thu nhập/chi tiêu chỉ tính INCOME/EXPENSE (loại trừ TRANSFER, DEBT_IN, DEBT_OUT).
 */
export const VALID = `t.deleted_at IS NULL AND t.status = 'CONFIRMED'`;

/** Biến động số dư của tài khoản a.id do giao dịch t (dùng trong SUM). */
export const FLOW_FOR_ACCOUNT = `CASE
  WHEN t.account_id = a.id AND t.transaction_type IN ('INCOME','DEBT_IN') THEN t.amount
  WHEN t.account_id = a.id AND t.transaction_type IN ('EXPENSE','DEBT_OUT','TRANSFER') THEN -t.amount
  WHEN t.transfer_to_account_id = a.id AND t.transaction_type = 'TRANSFER' THEN t.amount
  ELSE 0 END`;

/** Số dư tài khoản (alias a) tính đến ngày (tham số :asOf, bao gồm). */
export const BALANCE_AS_OF = `(a.opening_balance + COALESCE((
  SELECT SUM(${FLOW_FOR_ACCOUNT}) FROM transactions t
  WHERE (t.account_id = a.id OR t.transfer_to_account_id = a.id) AND ${VALID} AND t.transaction_date <= :asOf
), 0))`;

/** Biến động ròng toàn bộ tài sản (chuyển nội bộ triệt tiêu nhau). */
export const NET_WORTH_FLOW = `CASE
  WHEN t.transaction_type IN ('INCOME','DEBT_IN') THEN t.amount
  WHEN t.transaction_type IN ('EXPENSE','DEBT_OUT') THEN -t.amount
  ELSE 0 END`;
