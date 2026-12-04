import { query } from './db/postgres';

export async function saveAuditLog(action: string, data: any) {
  await query(
    "INSERT INTO audit_logs (action, data) VALUES ($1, $2)",
    [action, data]
  );
}
