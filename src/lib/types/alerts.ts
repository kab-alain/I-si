/**
 * Early Warning Alert Types
 * Explicitly distinguishes current hazard assessments from experimental future predictions.
 */

export type AlertType = 'flood' | 'drought';
export type AlertAnalysisType = 'assessment' | 'prediction';

export type AlertSeverity = 'warning' | 'critical';

export interface RiskAlert {
  id: string;
  analysisType: AlertAnalysisType;
  type: AlertType;
  severity: AlertSeverity;
  score: number; // 0-100 scale
  threshold: number;
  method?: string;
  horizonDays?: number | null;
  targetWindow?: { from: string; to: string } | null;
  message: string;
  location: {
    lat: number;
    lon: number;
    label?: string;
  };
  createdAt: string;
  acknowledged: boolean;
}

export interface AlertThresholds {
  flood: number; // 0-100 scale
  drought: number;
}

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  flood: 80,
  drought: 75,
};

export interface AlertEvaluationInput {
  lat: number;
  lon: number;
  floodScore: number; // 0-1 scale
  droughtScore: number; // 0-1 scale
  analysisType?: AlertAnalysisType;
  method?: string;
  horizonDays?: number | null;
  targetWindow?: { from: string; to: string } | null;
  locationLabel?: string;
  userEmail?: string;
}
