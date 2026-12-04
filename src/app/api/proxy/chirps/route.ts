import { z } from 'zod';
import { providerAccess, readJson, rwandaPoint } from '@/lib/server/provider-request';

const job = z.object({ id: z.union([z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/), z.number().int().nonnegative()]) }).strict();
const selection = z.object({
  datasetType: z.literal(3), operationType: z.literal(5), intervalType: z.literal(0),
  geometry: z.object({ type: z.literal('Point'), coordinates: rwandaPoint }).strict(),
  beginDate: z.string().max(10), endDate: z.string().max(10),
}).strict().refine(({ beginDate, endDate }) => {
  const start = Date.parse(beginDate), end = Date.parse(endDate);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 5 * 366 * 86400000;
});

async function handle(request: Request) {
  const denied = await providerAccess(request, 'chirps', 120);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const body = request.method === 'GET' ? { action: query.get('action'), data: { id: query.get('id') } } :
    await readJson(request);
  const envelope = z.object({ action: z.enum(['submitDataRequest','getDataRequestProgress','getDataFromRequest']), data: z.unknown() }).strict().safeParse(body);
  if (!envelope.success) return Response.json({ error: 'Invalid CHIRPS action' }, { status: 400 });
  const { action, data } = envelope.data;
  const url = new URL('https://climateserv.servirglobal.net/api/' + action + '/');
  const init: RequestInit = { redirect: 'error', signal: AbortSignal.timeout(25000) };
  if (action === 'submitDataRequest') {
    const input = selection.safeParse(data);
    if (!input.success || request.method !== 'POST') return Response.json({ error: 'Invalid rainfall selection' }, { status: 400 });
    init.method = 'POST';
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(input.data);
  } else {
    const parsed = job.safeParse(data);
    if (!parsed.success) return Response.json({ error: 'Invalid rainfall job' }, { status: 400 });
    url.searchParams.set('id', String(parsed.data.id));
  }
  try {
    const result = await fetch(url, init);
    if (!result.ok) throw new Error();
    return Response.json(await result.json());
  } catch {
    return Response.json({ error: 'CHIRPS data unavailable', available: false }, { status: 503 });
  }
}
export const GET = handle;
export const POST = handle;