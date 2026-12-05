import { providerAccess, rwandaPoint } from '@/lib/server/provider-request';

export async function GET(request: Request) {
  const denied = await providerAccess(request, 'power');
  if (denied) return denied;
  const q = new URL(request.url).searchParams;
  const params = q.get('parameters') ?? '';
  const lat = q.get('latitude'), lon = q.get('longitude');
  const start = q.get('start') ?? '', end = q.get('end') ?? '';
  const community = q.get('community') || 'RE';
  if ((q.get('endpoint') || 'temporal/daily/point') !== 'temporal/daily/point' ||
      !/^[A-Z0-9_]{1,24}(,[A-Z0-9_]{1,24}){0,14}$/.test(params) || !lat || !lon ||
      !rwandaPoint.safeParse([Number(lon), Number(lat)]).success || !['RE','AG','SB'].includes(community) ||
      !/^\d{8}$/.test(start) || !/^\d{8}$/.test(end) || start > end || +end.slice(0, 4) - +start.slice(0, 4) > 5) {
    return Response.json({ error: 'Invalid POWER selection' }, { status: 400 });
  }
  const query = new URLSearchParams({ parameters: params, latitude: lat, longitude: lon, start, end, community, format: 'JSON' });
  try {
    const result = await fetch('https://power.larc.nasa.gov/api/temporal/daily/point?' + query, {
      signal: AbortSignal.timeout(20000), redirect: 'error',
    });
    if (!result.ok) throw new Error();
    return Response.json(await result.json());
  } catch {
    return Response.json({ error: 'POWER data unavailable' }, { status: 502 });
  }
}