import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth/session';

const PUBLIC_API_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/health/db',
]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow Next.js internal and static asset files
  if (
    pathname.startsWith('/_next') ||
    pathname.includes('.') ||
    pathname.startsWith('/favicon.ico')
  ) {
    return NextResponse.next();
  }

  // Allow public auth & health endpoints
  if (PUBLIC_API_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // Allow Vercel Cron / authorized cron invocations with CRON_SECRET
  if (pathname === '/api/cron/reminders') {
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      return NextResponse.next();
    }
  }

  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(rawToken);

  // Protect all /api/* routes server-side
  if (pathname.startsWith('/api')) {
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Authentication required. Please log in.' },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Always allow accessing the login page
  if (pathname === '/login') {
    return NextResponse.next();
  }

  // Redirect unauthenticated page requests to /login
  if (!session) {
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('redirect', pathname);
    }
    const res = NextResponse.redirect(loginUrl);
    if (rawToken) {
      res.cookies.delete(SESSION_COOKIE_NAME);
    }
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
