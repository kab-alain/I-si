import { providerAccess } from '@/lib/server/provider-request';
import { locationAssessment } from '@/lib/server/location-assessment';

export async function GET(request: Request) {
  const denial = await providerAccess(request,'assessment',30);
  if (denial) return denial;
  const params = new URL(request.url).searchParams;
  const coords = ['lat','lon'].map(key => {
    const value = params.get(key);
    return value && value.trim() ? Number(value) : NaN;
  });
  const data = await locationAssessment(coords[0],coords[1]);
  return data ? Response.json(data,{headers:{'Cache-Control':'private, no-store'}}) :
    Response.json({error:'Select a point inside the Rwanda district boundaries.'},{status:400});
}
