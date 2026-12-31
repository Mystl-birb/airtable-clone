'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import type { CurrentUser } from '@/lib/session';
import { useBase } from '@/lib/bases/useBase';
import { useOpenBase } from '@/lib/bases/useOpenBase';
import { BaseRail } from './BaseRail';
import { BaseTopBar } from './BaseTopBar';
import { SnackbarProvider } from '@/components/ui/Snackbar';
import { TableBar } from '@/components/tables/TableBar';
import { ViewArea } from '@/components/views/ViewArea';
import { TableNavProvider } from '@/lib/tables/useTableNav';

// The base page's frame: rail on the left, then a column with the top bar, the table tabs (lesson 29) and the
// view area under them (view header + sidebar, lesson 30) around the page. Class "app" too: it brings the
// logged-in app's colours, shadows, font and button reset from globals.css (.app), so nothing is copied twice.
// Lesson 44: SnackbarProvider, so the base page can show the bottom-left toasts too ("Field updated", "Field moved to
// trash"); without it useShowToast() is the context's empty default and the toasts silently never appear.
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
      <SnackbarProvider>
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
              {/* lesson 46d: the tab bar and the view area read the open table from here, not from the URL */}
              <TableNavProvider baseId={baseId}>
                <TableBar baseId={baseId} base={base.data} />
                <ViewArea>{children}</ViewArea>
              </TableNavProvider>
            </>
          )}
        </div>
      </SnackbarProvider>
    </div>
  );
}