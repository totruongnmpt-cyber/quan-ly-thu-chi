import type { DB } from '../db.js';
import { nowISO } from './dates.js';

export function audit(db: DB, userId: number, entityType: string, entityId: number | null, action: string, before?: unknown, after?: unknown) {
  db.prepare(
    `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, before_data, after_data, created_at) VALUES (?,?,?,?,?,?,?)`,
  ).run(userId, entityType, entityId, action, before === undefined ? null : JSON.stringify(before), after === undefined ? null : JSON.stringify(after), nowISO());
}
