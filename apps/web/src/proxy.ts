import { NextResponse, type NextRequest } from 'next/server';

// Next 16's "proxy" (was called middleware): runs before every matching request.
// "/" is two pages, like airtable.com: the marketing homepage, or your Home if you're logged in.
// We only check that the cookie EXISTS (fast, no API call). (app)/layout.tsx checks it's valid.
export function proxy(request: NextRequest) {
  if (request.cookies.has('session')) {
    // rewrite = show /home's page but keep "/" in the address bar (a redirect would change the URL)
    return NextResponse.rewrite(new URL('/home', request.url));
  }
  return NextResponse.next();
}

// Only run for "/" itself, not for /login, /api/..., images etc.
export const config = { matcher: '/' };