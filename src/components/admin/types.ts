export type AdminSectionId =
  | 'overview'
  | 'users'
  | 'subscribers'
  | 'alerts'
  | 'models'
  | 'data'
  | 'config'
  | 'security'
  | 'audit';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: 'analyst' | 'public_user' | 'admin';
  createdAt: string;
  organization?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
}

export interface SubscriptionStats {
  total: number;
  active: number;
  inactive: number;
  byFrequency: {
    immediate: number;
    daily: number;
    weekly: number;
  };
}

export interface AdminSubscriptionRow {
  id: string;
  email: string;
  lat: number;
  lon: number;
  location: string | null;
  district: string | null;
  channel: string;
  preferences: {
    frequency?: 'immediate' | 'daily' | 'weekly';
    minSeverity?: string;
    eventTypes?: Record<string, boolean>;
  };
  isActive: boolean;
  createdAt: string | null;
  verifiedAt: string | null;
  lastNotified: string | null;
}

export interface ActiveSessionRow {
  sessionId: string;
  sessionPreview: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  isChallenge: boolean;
  attempts: number;
  expiresAt: string | null;
  isCurrentUser: boolean;
}

export interface DeliveryLogRow {
  id: number;
  alertId: string;
  recipientEmail: string;
  channel: string;
  status: string;
  errorMessage: string | null;
  attemptedAt: string | null;
  deliveredAt: string | null;
  hazardType: string | null;
  district: string | null;
}

export interface StoredAnalysisSummaryRow {
  id: number;
  analysisType: 'assessment' | 'prediction';
  hazardType: 'flood' | 'drought' | 'combined';
  method: string;
  status: string;
  district: string | null;
  lat: number;
  lon: number;
  generatedAt: string;
  horizonDays: number | null;
  score: number | null;
  classification: string | null;
}

export interface MaintenanceTelemetry {
  services: {
    database: { connected: boolean; latencyMs: number };
    email: { configured: boolean; provider: string };
    anthropicAi: { configured: boolean };
    sentinelHub: { configured: boolean };
    openTopography: { configured: boolean };
    mapbox: { configured: boolean };
    cronScheduler: { configured: boolean };
    googleSheets: { configured: boolean };
  };
  tableCounts: Record<string, number>;
  sessions: ActiveSessionRow[];
  rateLimits: { total: number; active: number };
  analysisSummary: Array<{ analysisType: string; status: string; count: number }>;
  recentAnalyses: StoredAnalysisSummaryRow[];
  deliveries: DeliveryLogRow[];
  deliveryTotals: {
    total: number;
    sent: number;
    failed: number;
    skippedDuplicate: number;
    skippedIneligible: number;
  };
}
