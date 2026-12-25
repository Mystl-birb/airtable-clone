import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from './api';

// Lesson 33: a table's records come in pages of PAGE_SIZE rows (100 = ours; the API allows up to 500).
// The grid asks only for the pages under the visible rows, so a 100k-row table never loads all at once.
export const PAGE_SIZE = 100;

// One page as a TanStack Query "recipe" (key + fetch function), shared by every page the grid asks for.
// Key ['tables', id, 'records', page]: invalidating ['tables', id, 'records'] refreshes every page at once.
// Every page carries `total`, the table's row count, which sizes the scrollbar. null = 404.
export function recordPageQuery(tableId: string, page: number) {
  return queryOptions({
    queryKey: ['tables', tableId, 'records', page],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.records({
        params: { id: tableId },
        query: { offset: page * PAGE_SIZE, limit: PAGE_SIZE },
        fetchOptions: { signal },
      });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load the records.');
      return res.body;
    },
    staleTime: 30_000, // ours: scrolling back to a page within 30 s reuses it without asking the API again
  });
}

// The generator's mutation key: the grid watches it (useIsMutating) to say "Adding … records" at the bottom
export const generateKey = (tableId: string | undefined) => ['tables', tableId, 'generate'] as const;

// "Add 100,000 test rows" (lesson 33, ours): the API makes the rows in one SQL statement (a few seconds), then
// every cached page of this table is marked old and the visible ones load again, with the new total.
export function useGenerateRecords(tableId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: generateKey(tableId),
    mutationFn: async (count: number) => {
      const res = await browserApi.tables.generate({ params: { id: tableId! }, body: { count } });
      if (res.status !== 201) throw new Error('Could not add the rows.');
      return res.body;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] }),
  });
}