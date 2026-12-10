/**
 * Audit Log Types
 */

export type AuditAction =
  | 'login'
  | 'user_signup'
  | 'user_updated'
  | 'user_deleted'
  | 'analyst_approved'
  | 'analyst_rejected'
  | 'user_role_updated'
  | 'alert_created'
  | 'alert_approved'
  | 'alert_rejected'
  | 'alert_published'
  | 'alert_deleted'
  | 'scheduled_notification_dispatch'
  | 'system_config_updated'
  | 'report_download'
  | 'FETCH_USERS';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  action: AuditAction;
  details?: string;
}
