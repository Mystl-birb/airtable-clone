'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useBase } from '@/lib/bases/useBase';

// Makes sure the URL names one of the base's tables AND one of that table's views (lessons 29 and 30b).
// airtable.com opens /appX at the first table's first view, and so do we: /base/{baseId}, /base/{baseId}/{tableId}
// and any unknown or deleted table / view are replaced by the right /base/{baseId}/{tableId}/{viewId}.
// replace (not push): the Back button skips the address that only redirected.
// It reads the same ['bases', 'detail', baseId] cache as the frame (no second request) and draws nothing.
export function TableGate({ baseId, tableId, viewId }: { baseId: string; tableId?: string; viewId?: string }) {
  const router = useRouter();
  const { data: base } = useBase(baseId);
  const tables = base?.tables;
  const table = tables?.find((t) => t.id === tableId) ?? tables?.[0]; // the URL's table, else the first one
  const view = table?.views.find((v) => v.id === viewId) ?? table?.views[0]; // the URL's view, else the first one
  const target = table && view ? `/base/${baseId}/${table.id}/${view.id}` : null;
  const known = table?.id === tableId && view?.id === viewId;

  useEffect(() => {
    if (!target || known) return; // still loading, nothing to open, or already fine
    router.replace(target);
  }, [target, known, router]);

  return null;
}