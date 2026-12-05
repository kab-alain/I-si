'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { RiskAlert } from '@/lib/types/alerts';
import { useAuthStore } from '@/lib/store/auth-store';
import { canReviewAlerts } from '@/lib/auth/permissions';

interface UseEarlyWarningAlertsOptions {
  lat?: number | null;
  lon?: number | null;
  floodScore?: number;
  droughtScore?: number;
  analysisId?: number | null;
  analysisType?: 'assessment' | 'prediction';
  method?: string;
  horizonDays?: number | null;
  targetWindow?: { from: string; to: string } | null;
  dataFreshnessAsOf?: string | null;
  isStale?: boolean;
  district?: string | null;
  locationLabel?: string;
  sourceSummary?: string | null;
  enabled?: boolean;
}

/**
 * Watches valid, non-stale risk scores and submits indicative threshold exceedances
 * to `/api/alerts` (persisted as `pending_review` candidates for Analyst review).
 */
export function useEarlyWarningAlerts({
  lat,
  lon,
  floodScore = 0,
  droughtScore = 0,
  analysisId = null,
  analysisType = 'assessment',
  method,
  horizonDays = null,
  targetWindow = null,
  dataFreshnessAsOf = null,
  isStale = false,
  district = null,
  locationLabel,
  sourceSummary = null,
  enabled = true,
}: UseEarlyWarningAlertsOptions) {
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const lastEvaluatedRef = useRef<string>('');
  const user = useAuthStore((s) => s.user);

  const evaluate = useCallback(async () => {
    if (!enabled || isStale || lat == null || lon == null) return;

    const key = `${analysisType},${lat.toFixed(4)},${lon.toFixed(4)},${floodScore.toFixed(2)},${droughtScore.toFixed(2)},${dataFreshnessAsOf ?? ''}`;
    if (lastEvaluatedRef.current === key) return;
    lastEvaluatedRef.current = key;

    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lon,
          floodScore,
          droughtScore,
          analysisId,
          analysisType,
          method,
          horizonDays,
          targetWindow,
          dataFreshnessAsOf,
          isStale,
          district,
          locationLabel,
          sourceSummary,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.alerts?.length > 0) {
          setAlerts((prev) => {
            const existingIds = new Set(prev.map((a) => a.id));
            const newOnes = (data.alerts as RiskAlert[]).filter((a) => !existingIds.has(a.id));
            return [...newOnes, ...prev];
          });
        }
      }
    } catch {
      // Non-blocking — risk display still works
    }
  }, [
    enabled,
    isStale,
    lat,
    lon,
    floodScore,
    droughtScore,
    analysisId,
    analysisType,
    method,
    horizonDays,
    targetWindow,
    dataFreshnessAsOf,
    district,
    locationLabel,
    sourceSummary,
  ]);

  useEffect(() => {
    evaluate();
  }, [evaluate]);

  const dismissAlert = useCallback(
    async (alertId: string) => {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
      );
      if (!canReviewAlerts(user?.role)) return;
      try {
        await fetch('/api/alerts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'acknowledge', alertId }),
        });
      } catch {
        // Dismissed locally regardless
      }
    },
    [user?.role]
  );

  return { alerts, dismissAlert };
}
