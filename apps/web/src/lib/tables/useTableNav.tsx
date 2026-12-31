'use client';

import { createContext, startTransition, use, useOptimistic } from 'react';
import { useParams, useRouter } from 'next/navigation';

// Lesson 46d: which table and view are open, as the SCREEN shows them. Normally that's the URL. Right after a click
// it's the clicked table, before the server has answered: the tab, the toolbar and the grid swap at once (like
// airtable.com), and the data starts loading while Next fetches the new page.
type Open = { tableId?: string; viewId?: string };
type TableNav = Open & { show: (tableId: string, viewId: string) => void };

const TableNavContext = createContext<TableNav | null>(null);

export function TableNavProvider({ baseId, children }: { baseId: string; children: React.ReactNode }) {
  const params = useParams<{ tableId?: string; viewId?: string }>();
  const router = useRouter();
  // useOptimistic: "shown" = the URL's ids, EXCEPT while a transition that set it is still running. Then it's
  // the clicked ids. When the navigation finishes, it falls back to the URL by itself (by then the same ids), so
  // there's nothing to reset by hand.
  const [shown, setShown] = useOptimistic<Open>({ tableId: params.tableId, viewId: params.viewId });

  function show(tableId: string, viewId: string) {
    startTransition(() => {
      setShown({ tableId, viewId });
      router.push(`/base/${baseId}/${tableId}/${viewId}`);
    });
  }

  return <TableNavContext value={{ ...shown, show }}>{children}</TableNavContext>;
}

export function useTableNav() {
  const nav = use(TableNavContext);
  if (!nav) throw new Error('useTableNav needs <TableNavProvider> (BaseFrame) above it');
  return nav;
}