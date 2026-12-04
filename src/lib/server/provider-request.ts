import { z } from 'zod';
import { authorize, takeBudget } from '@/lib/auth/session';

export const rwandaPoint = z.tuple([z.number().min(28.7).max(31), z.number().min(-2.9).max(-1)]);
export const rwandaBox = z.tuple([z.number(), z.number(), z.number(), z.number()]).refine(
  ([west, south, east, north]) => rwandaPoint.safeParse([west, south]).success &&
    rwandaPoint.safeParse([east, north]).success && east > west && north > south &&
    east - west <= 1 && north - south <= 1,
);

export async function providerAccess(request: Request, provider: string, limit = 30) {
  const access = await authorize(request);
  if (access.error) return access.error;
  if (!(await takeBudget(provider, access.user.id, limit, 600))) {
    return Response.json({ error: 'Provider request limit reached' }, { status: 429 });
  }
}

export async function readJson(request: Request, maxBytes = 8192): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}