/**
 * PostgreSQL-based audit log storage (replaces file-based storage).
 */

import { randomUUID } from 'node:crypto';
import { query } from './postgres';
import type { AuditAction, AuditLogEntry } from '@/lib/types/audit-log';

function generateLogId(): string {
  return `log_${randomUUID()}`;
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
  await query('INSERT INTO audit_logs (action, data) VALUES ($1, $2)', [
    action,
    JSON.stringify(entry),
  ]);
  return entry;
}

export async function getAuditLogs(limit = 200): Promise<AuditLogEntry[]> {
  const result = await query(
    'SELECT id, action, data FROM audit_logs ORDER BY id DESC LIMIT $1',
    [limit]
  );
  return result.rows.map((row: { id: string; action: string; data: AuditLogEntry | string }) => {
    let entry: Partial<AuditLogEntry & { time?: string; createdAt?: string }> = {};
    if (typeof row.data === 'string') {
      try {
        entry = JSON.parse(row.data);
      } catch {
        entry = {};
      }
    } else if (row.data && typeof row.data === 'object') {
      entry = { ...row.data };
    }
    return {
      id: entry.id || String(row.id),
      timestamp: entry.timestamp || entry.time || entry.createdAt || new Date().toISOString(),
      user: entry.user || 'Unknown',
      action: (row.action || entry.action) as AuditAction,
      details: entry.details || '',
    } as AuditLogEntry;
  });
}
