import { cache } from 'react';
import { cookies } from 'next/headers';
import { initClient } from '@ts-rest/core';
import { contract } from '@airtable/contract';

// The SERVER's typed client: Next's server talks to NestJS directly (no browser, no /api rewrite),
// so it needs the full address. Same API_URL as next.config.ts.
const serverApi = initClient(contract, {
  baseUrl: `${process.env.API_URL ?? 'http://localhost:4000'}/api`,
  baseHeaders: {},
});

// Who is logged in? null = nobody (or a stale cookie). Server components only.
// cache(): within one page render, the layout and the page can both call this and the API is asked once.
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get('session')?.value;
  if (!token) return null;
  const res = await serverApi.auth.me({
    extraHeaders: { cookie: `session=${token}` }, // pass the browser's cookie on to the API
    fetchOptions: { cache: 'no-store' }, // never reuse an old answer: logins change
  });
  return res.status === 200 ? res.body : null;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;