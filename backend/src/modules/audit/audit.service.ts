import { db, IDatabaseClient } from '../../database';

export interface AuditLogEntry {
  userId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, any>;
  status?: 'SUCCESS' | 'FAILED' | 'WARNING';
  ipAddress?: string;
}

export class AuditService {
  static async log(entry: AuditLogEntry, client?: IDatabaseClient): Promise<void> {
    const sql = `
      INSERT INTO audit_logs (user_id, action, target_type, target_id, metadata, status, ip_address)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `;
    const params = [
      entry.userId || null,
      entry.action,
      entry.targetType || null,
      entry.targetId || null,
      JSON.stringify(entry.metadata || {}),
      entry.status || 'SUCCESS',
      entry.ipAddress || null,
    ];

    try {
      if (client) {
        await client.query(sql, params);
      } else {
        await db.query(sql, params);
      }
    } catch (err) {
      console.error('[AUDIT] Failed to write audit log:', err);
    }
  }

  static async getLogs(limit = 100, offset = 0, actionFilter?: string) {
    let sql = `
      SELECT a.*, u.email as user_email, u.role as user_role
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
    `;
    const params: any[] = [];

    if (actionFilter) {
      sql += ` WHERE a.action = $1`;
      params.push(actionFilter);
    }

    sql += ` ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const res = await db.query(sql, params);
    return res.rows;
  }
}
