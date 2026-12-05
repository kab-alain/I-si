import { authorize, takeBudget } from '@/lib/auth/session';
import { locationPrediction } from '@/lib/server/location-prediction';
import { savePredictionRecords } from '@/lib/db/analyses-db';

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access.error) return access.error;
  if (!(await takeBudget('prediction', access.user.id, 30, 600))) {
    return Response.json({ error: 'Provider request limit reached' }, { status: 429 });
  }

  const params = new URL(request.url).searchParams;
  const coords = ['lat', 'lon'].map((key) => {
    const value = params.get(key);
    return value && value.trim() ? Number(value) : NaN;
  });

  const data = await locationPrediction(coords[0], coords[1]);
  if (!data) {
    return Response.json(
      { error: 'Select a point inside the Rwanda district boundaries.' },
      { status: 400 }
    );
  }

  const analysisIds = await savePredictionRecords(data, access.user.id);
  return Response.json(
    { ...data, analysisIds },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
