'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { browserApi } from '@/lib/api';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import type { RecordQuery } from '@/lib/records/useRecords';

// Lesson 49: Find in view. The find bar (in the toolbar) and the grid are far apart in the tree, so the search
// state lives in a tiny store per view (like lesson 48's collapsed groups): the bar writes the text and the current
// match; the grid finds the matches and reports how many there are. useSyncExternalStore = React's way to read it.
export type FindMatch = { index: number | null; fieldId: string }; // index null = the field's NAME (header)
export type FindState = { query: string; current: number; count: number; loading: boolean; truncated: boolean };
const NO_FIND: FindState = { query: '', current: 0, count: 0, loading: false, truncated: false };

const finds = new Map<string, FindState>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function patch(viewId: string, change: Partial<FindState>) {
  const old = finds.get(viewId) ?? NO_FIND;
  const next = { ...old, ...change };
  next.current = Math.min(next.current, Math.max(next.count - 1, 0)); // fewer matches now: stay on the last one
  if ((Object.keys(next) as (keyof FindState)[]).every((k) => next[k] === old[k])) return; // nothing changed
  finds.set(viewId, next);
  listeners.forEach((l) => l());
}

export function useFindState(viewId: string): FindState {
  return useSyncExternalStore(subscribe, () => finds.get(viewId) ?? NO_FIND, () => NO_FIND);
}
export function setFindQuery(viewId: string, query: string) {
  patch(viewId, { query, current: 0 }); // new text: back to the first match
}
// Enter / Shift+Enter / the arrows (measured: both ends wrap around)
export function stepFind(viewId: string, by: 1 | -1) {
  const { current, count } = finds.get(viewId) ?? NO_FIND;
  if (count > 0) patch(viewId, { current: (current + by + count) % count });
}
export function reportFind(viewId: string, count: number, loading: boolean, truncated: boolean) {
  patch(viewId, { count, loading, truncated });
}
export function clearFind(viewId: string) {
  if (finds.delete(viewId)) listeners.forEach((l) => l());
}

// The server's matches for the typed text, debounced 200ms (like lesson 25), in the view's order (query = the
// grid's own sort + filter). Its key is NOT under 'records' (the record mutations rewrite everything there).
// version = page 0's dataUpdatedAt: when the grid's pages refetch (an edit, a new row) the matches refetch too.
// text = the text the matches are for ('' = no search): the grid marks and counts with it.
export function useSearchRows(tableId: string, text: string, query: RecordQuery, enabled: boolean, version: number) {
  const typed = text.trim();
  const q = useDebouncedValue(typed, 200);
  const on = enabled && q !== '';
  const result = useQuery({
    queryKey: ['tables', tableId, 'search', q, query.sort, query.filter],
    enabled: on,
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.search({
        params: { id: tableId },
        query: { q, sort: query.sort || undefined, filter: query.filter || undefined },
        fetchOptions: { signal },
      });
      if (res.status !== 200) throw new Error('Could not search the view.');
      return res.body;
    },
  });
  const { refetch } = result;
  const seen = useRef(version);
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    if (on) void refetch();
  }, [version, on, refetch]);
  return {
    text: on ? q : '',
    data: on ? result.data : undefined,
    loading: typed !== q || (on && result.isFetching), // still typing, or waiting for the answer
  };
}