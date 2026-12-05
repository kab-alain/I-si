import { useQuery } from '@tanstack/react-query';
import type { LocationPrediction } from '@/lib/server/location-prediction';

export function useLocationPredictions(
  lat?: number | null,
  lon?: number | null,
  enabled = true
) {
  return useQuery<LocationPrediction>({
    queryKey: ['location-predictions-v1', lat, lon],
    enabled: enabled && lat != null && lon != null,
    staleTime: 15 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      const result = await fetch(`/api/predictions?lat=${lat}&lon=${lon}`, { signal });
      if (!result.ok) {
        throw new Error(
          result.status === 400
            ? 'Select a location inside Rwanda.'
            : result.status === 401
              ? 'Sign in to view experimental future predictions.'
              : 'Prediction service unavailable.'
        );
      }
      return result.json();
    },
  });
}
