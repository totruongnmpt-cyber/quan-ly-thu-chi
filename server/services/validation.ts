import { z } from 'zod';
import { isValidDate } from '../lib/dates.js';
import { MAX_AMOUNT } from '../lib/money.js';

export const zDate = z.string().refine(isValidDate, 'Ngày không hợp lệ (YYYY-MM-DD)');
export const zAmount = z
  .number({ error: 'Số tiền không hợp lệ' })
  .int('Số tiền phải là số nguyên đồng')
  .positive('Số tiền phải lớn hơn 0')
  .max(MAX_AMOUNT, 'Số tiền vượt giới hạn');
export const zId = z.number().int().positive();
export const zOptId = z.number().int().positive().nullish();
