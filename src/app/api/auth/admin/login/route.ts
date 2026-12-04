import { passwordLogin } from '@/lib/auth/login';

export async function POST(request: Request) {
  return passwordLogin(request, true);
}