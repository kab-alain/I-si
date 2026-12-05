import { z } from 'zod';
import { providerAccess, readJson, rwandaBox } from '@/lib/server/provider-request';

const selection = z.object({
  bbox: rwandaBox.refine(([w,s,e,n]) => e - w <= 0.1 && n - s <= 0.1),
  demType: z.enum(['SRTMGL3', 'SRTMGL1', 'AW3D30', 'SRTMGL1_E']),
}).strict();

export async function POST(request: Request) {
  const denied = await providerAccess(request, 'terrain');
  if (denied) return denied;
  const parsed = selection.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: 'Invalid terrain selection' }, { status: 400 });
  const key = process.env.OPENTOPOGRAPHY_API_KEY;
  if (!key) return Response.json({ error: 'Terrain provider unavailable' }, { status: 503 });
  const [west, south, east, north] = parsed.data.bbox;
  const params = new URLSearchParams({ west: String(west), south: String(south), east: String(east),
    north: String(north), demtype: parsed.data.demType, outputFormat: 'GTiff', API_Key: key });
  try {
    const terrain = await fetch('https://portal.opentopography.org/API/globaldem?' + params, {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    if (!terrain.ok || !/image\/tiff|application\/(octet-stream|geotiff)/i.test(terrain.headers.get('content-type') ?? '')) {
      throw new Error();
    }
    return new Response(terrain.body, { headers: { 'Content-Type': 'image/tiff', 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'Terrain data unavailable' }, { status: 502 });
  }
}