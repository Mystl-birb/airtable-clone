'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useBase } from '@/lib/useBase';

// Makes sure the URL names one of the base's tables (lesson 29). airtable.com opens /appX at the first table,
// and so do we: /base/{baseId} and /base/{baseId}/{unknown or deleted table} are replaced by the first table's
// URL. replace (not push): the Back button skips the address that only redirected.
// It reads the same ['bases', 'detail', baseId] cache as the frame (no second request) and draws nothing.
export function TableGate({ baseId, tableId }: { baseId: string; tableId?: string }) {
  const router = useRouter();
  const { data: base } = useBase(baseId);
  const tables = base?.tables;
  const known = tables?.some((t) => t.id === tableId) ?? false;

  useEffect(() => {
    if (!tables || known || tables.length === 0) return; // still loading, already fine, or nothing to open
    router.replace(`/base/${baseId}/${tables[0].id}`);
  }, [tables, known, baseId, router]);

  return null;
}