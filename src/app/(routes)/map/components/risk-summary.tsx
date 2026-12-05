'use client';
import { useClickedCoordinates } from '@/lib/store/map-store';
import { CurrentAssessmentCard } from '@/components/current-assessment-card';
import { CoordinateDisplay } from '@/components/coordinate-display';

export function RiskSummary() {
  const point = useClickedCoordinates();
  return <div className="space-y-4"><CoordinateDisplay/><CurrentAssessmentCard lat={point?.lat} lon={point?.lon} actions/></div>;
}
