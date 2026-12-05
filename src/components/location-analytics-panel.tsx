'use client';
import { CurrentAssessmentCard } from '@/components/current-assessment-card';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

export function LocationAnalyticsPanel({lat,lon,onClose}:{lat:number;lon:number;onClose:()=>void}) {
  return <aside className="absolute top-4 right-4 z-20 w-80 max-h-[85%] overflow-y-auto rounded-xl bg-background shadow-lg">
    <Button className="float-right" size="icon" variant="ghost" aria-label="Close assessment" onClick={onClose}><X/></Button>
    <CurrentAssessmentCard lat={lat} lon={lon}/></aside>;
}
