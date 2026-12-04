import { z } from 'zod';
import { providerAccess, readJson, rwandaPoint } from '@/lib/server/provider-request';

const batch = z.object({ locations: z.array(z.object({
  latitude: z.number(), longitude: z.number(),
}).strict().refine(p => rwandaPoint.safeParse([p.longitude, p.latitude]).success)).min(1).max(100) }).strict();

export async function POST(request: Request) {
  const denied = await providerAccess(request, 'elevation');
  if (denied) return denied;
  const selection = batch.safeParse(await readJson(request));
  if (!selection.success) return Response.json({ error: 'Invalid elevation point list' }, { status: 400 });
  try {
    const result = await fetch('https://api.open-elevation.com/api/v1/lookup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(selection.data),
      signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!result.ok) throw new Error();
    return Response.json(await result.json());
  } catch {
    return Response.json({ error: 'Elevation unavailable' }, { status: 502 });
  }
}