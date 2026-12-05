import { useQuery } from '@tanstack/react-query';
import type { LocationAssessment } from '@/lib/server/location-assessment';

export function useLocationAnalytics(lat?:number|null,lon?:number|null,enabled=true) {
  return useQuery<LocationAssessment>({
    queryKey:['current-assessment-v1',lat,lon], enabled:enabled && lat != null && lon != null,
    staleTime:15*60*1000, retry:false,
    queryFn:async ({signal})=>{
      const result=await fetch('/api/assessments/current?lat='+lat+'&lon='+lon,{signal});
      if(!result.ok) throw new Error(result.status===400 ? 'Select a location inside Rwanda.' :
        result.status===401 ? 'Sign in to view this assessment.' : 'Assessment service unavailable.');
      return result.json();
    },
  });
}
