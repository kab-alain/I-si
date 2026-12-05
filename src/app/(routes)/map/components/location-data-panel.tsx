'use client';
import { useClickedCoordinates } from '@/lib/store/map-store';
import { CurrentAssessmentCard } from '@/components/current-assessment-card';

export function LocationDataPanel() {
  const point = useClickedCoordinates();
  return <CurrentAssessmentCard lat={point?.lat} lon={point?.lon}/>;
}
