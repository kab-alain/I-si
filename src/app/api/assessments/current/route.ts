import { authorize, takeBudget } from '@/lib/auth/session';
import { locationAssessment } from '@/lib/server/location-assessment';
import { saveAssessmentRecord } from '@/lib/db/analyses-db';

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access.error) return access.error;
  if (!(await takeBudget('assessment', access.user.id, 30, 600))) {
    return Response.json({ error: 'Provider request limit reached' }, { status: 429 });
  }

  const params = new URL(request.url).searchParams;
  const coords = ['lat', 'lon'].map((key) => {
    const value = params.get(key);
    return value && value.trim() ? Number(value) : NaN;
  });

  const data = await locationAssessment(coords[0], coords[1]);
  if (!data) {
    return Response.json(
      { error: 'Select a point inside the Rwanda district boundaries.' },
      { status: 400 }
    );
  }

  const analysisId = await saveAssessmentRecord(data, access.user.id);
  return Response.json(
    { ...data, analysisId },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
