'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import type { CurrentUser } from '@/lib/session';
import { useBase } from '@/lib/useBase';
import { useOpenBase } from '@/lib/useOpenBase';
import { BaseRail } from './BaseRail';
import { BaseTopBar } from './BaseTopBar';
import { TableBar } from './TableBar';
import { ViewArea } from './ViewArea';

// The base page's frame: rail on the left, then a column with the top bar, the table tabs (lesson 29) and the
// view area under them (view header + sidebar, lesson 30) around the page. Class "app" too: it brings the
// logged-in app's colours, shadows, font and button reset from globals.css (.app), so nothing is copied twice.
export function BaseFrame({ baseId, user, children }: { baseId: string; user: CurrentUser; children: React.ReactNode }) {
  const base = useBase(baseId);

  // Once per opened base: "Opened just now" on Home. mutate from useMutation keeps the same identity between
  // renders, so this effect does not run again on every render. (In development React runs effects twice on
  // purpose, so you may see two POSTs there; both just set the time to now.)
  const { mutate: markOpened } = useOpenBase();
  useEffect(() => {
    markOpened(baseId);
  }, [baseId, markOpened]);

  return (
    <div className="app base-app">
      <BaseRail user={user} />
      <div className="base-main">
        {/* null = 404, isError = anything else that went wrong (our own message; airtable.com's not measured) */}
        {base.data === null || base.isError ? (
          <div className="base-missing" role="alert">
            <p>
              {base.isError
                ? 'Could not load this base. Try reloading the page.'
                : 'This base does not exist, or you do not have access to it.'}
            </p>
            <Link href="/">Back to home</Link>
          </div>
        ) : (
          <>
            <BaseTopBar baseId={baseId} base={base.data} />
            <TableBar baseId={baseId} base={base.data} />
            <ViewArea>{children}</ViewArea>
          </>
        )}
      </div>
    </div>
  );
}