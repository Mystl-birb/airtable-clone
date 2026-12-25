import { useQuery } from '@tanstack/react-query';
import { browserApi } from './api';

// A table's records (rows), in row order (lesson 32: the grid). All of them for now; lesson 33 loads them in pages
// (100k rows can't come in one response). Key ['tables', id, 'records']: it starts with useTable's ['tables', id],
// so invalidating a table also refreshes its records. null = 404.
export function useRecords(tableId: string | undefined) {
  return useQuery({
    queryKey: ['tables', tableId, 'records'],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.records({ params: { id: tableId! }, fetchOptions: { signal } });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load the records.');
      return res.body;
    },
    enabled: !!tableId,
  });
}