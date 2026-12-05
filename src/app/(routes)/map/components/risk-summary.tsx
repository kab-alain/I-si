'use client';

import { useClickedCoordinates } from '@/lib/store/map-store';
import { CurrentAssessmentCard } from '@/components/current-assessment-card';
import { FuturePredictionsCard } from '@/components/future-predictions-card';
import { RiskComparisonCard } from '@/components/risk-comparison-card';
import { CoordinateDisplay } from '@/components/coordinate-display';

export function RiskSummary() {
  const point = useClickedCoordinates();
  return (
    <div className="space-y-4">
      <CoordinateDisplay />
      <RiskComparisonCard lat={point?.lat} lon={point?.lon} compact />
      <CurrentAssessmentCard lat={point?.lat} lon={point?.lon} actions />
      <FuturePredictionsCard lat={point?.lat} lon={point?.lon} compact />
    </div>
  );
}
