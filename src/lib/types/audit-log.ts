/**
 * Audit Log Types
 */

export type AuditAction =
  | 'login'
  | 'user_signup'
  | 'user_created'
  | 'user_updated'
  | 'user_deleted'
  | 'user_sessions_revoked'
  | 'analyst_approved'
  | 'analyst_rejected'
  | 'user_role_updated'
  | 'subscription_updated'
  | 'subscription_deleted'
  | 'alert_created'
  | 'alert_approved'
  | 'alert_rejected'
  | 'alert_published'
  | 'alert_deleted'
  | 'scheduled_notification_dispatch'
  | 'manual_notification_dispatch'
  | 'system_config_updated'
  | 'maintenance_action'
  | 'ml_model_retrained'
  | 'ml_model_activated'
  | 'national_risk_scan'
  | 'report_download'
  | 'FETCH_USERS';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  action: AuditAction;
  details?: string;
}
