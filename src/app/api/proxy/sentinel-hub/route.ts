import { z } from 'zod';
import { sentinelProducts } from '@/lib/server/sentinel-products';
import { providerAccess, readJson, rwandaBox } from '@/lib/server/provider-request';

const selection = z.object({
  product: z.enum(['ndvi', 'moisture', 'ndwi', 'flood', 'falseColor']),
  bbox: rwandaBox,
  timeRange: z.string().max(21).optional(),
}).strict();

export async function POST(request: Request) {
  const denied = await providerAccess(request, 'sentinel');
  if (denied) return denied;
  const parsed = selection.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: 'Invalid satellite selection' }, { status: 400 });

  const { product, bbox, timeRange } = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  const pastMonth = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const dates = timeRange === undefined ? [pastMonth, today] : timeRange.split('/');
  const [from, to] = dates;
  if (dates.length !== 2 || !dates.every(date => z.iso.date().safeParse(date).success) ||
      from > to || to > today || Date.parse(to) - Date.parse(from) > 31 * 86400000) {
    return Response.json({ error: 'Select up to 31 days ending today or earlier' }, { status: 400 });
  }

  const clientId = process.env.SENTINEL_CLIENT_ID;
  const clientSecret = process.env.SENTINEL_CLIENT_SECRET;
  if (!clientId || !clientSecret) return Response.json({ error: 'Satellite processing unavailable' }, { status: 503 });
  try {
    const auth = await fetch('https://services.sentinel-hub.com/oauth/token', {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
    });
    if (!auth.ok) throw new Error();
    const { access_token: token } = await auth.json();
    if (typeof token !== 'string' || !token) throw new Error();
    const { dataset, evalscript } = sentinelProducts[product];
    const result = await fetch('https://services.sentinel-hub.com/api/v1/process', {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'image/png' },
      body: JSON.stringify({
        input: { bounds: { bbox }, data: [{ type: dataset, dataFilter: { timeRange: {
          from: from + 'T00:00:00Z', to: to + 'T23:59:59Z',
        } } }] },
        output: { width: 512, height: 512, responses: [{ identifier: 'default', format: { type: 'image/png' } }] },
        evalscript,
      }),
    });
    if (!result.ok || !result.headers.get('content-type')?.startsWith('image/png')) throw new Error();
    return new Response(result.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'Satellite image unavailable' }, { status: 502 });
  }
}