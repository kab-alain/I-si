/**
 * PostgreSQL-based audit log storage (replaces file-based storage).
 */

import { query } from './postgres';
import type { AuditAction, AuditLogEntry } from '@/lib/types/audit-log';

function generateLogId(): string {
  return `log_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function createAuditLog(
  user: string,
  action: AuditAction,
  details?: string
): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    id: generateLogId(),
    timestamp: new Date().toISOString(),
    user,
    action,
    details,
  };
  await query(
    "INSERT INTO audit_logs (action, data) VALUES ($1, $2)",
    [action, JSON.stringify(entry)]
  );
  return entry;
}

export async function getAuditLogs(limit = 200): Promise<AuditLogEntry[]> {
  const result = await query(
    "SELECT id, action, data FROM audit_logs ORDER BY id DESC LIMIT $1",
    [limit]
  );
  return result.rows.map((row: { id: string; action: string; data: AuditLogEntry | string }) => {
    let entry: any;
    if (typeof row.data === 'string') {
      try {
        entry = JSON.parse(row.data);
      } catch {
        entry = {};
      }
    } else {
      entry = { ...row.data };
    }
    return {
      id: entry.id || String(row.id),
      timestamp: entry.timestamp || entry.time || entry.createdAt || new Date().toISOString(),
      user: entry.user || 'Unknown',
      action: row.action || entry.action,
      details: entry.details || '',
    } as AuditLogEntry;
  });
}
