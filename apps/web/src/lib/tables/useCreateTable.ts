import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// "+ Add or import" → Start from scratch (lesson 29). Not optimistic: the new table's id comes from the server,
// and the page goes to /base/{baseId}/{tableId}, so we wait for the answer (it is quick).
// On success the new tab is added to the base page's cache by hand BEFORE the caller navigates: the tab is
// there at once, and TableGate (which sends unknown table ids to the first table) already knows the new id.
export function useCreateTable(baseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await browserApi.tables.create({ params: { baseId }, body: {} });
      if (res.status !== 201) throw new Error('Could not add the table.');
      return res.body;
    },
    onSuccess: (table) => {
      queryClient.setQueryData<BaseDetail | null>(['bases', 'detail', baseId], (old) =>
        old ? { ...old, tables: [...old.tables, table] } : old,
      );
      // Then ask for the real list, without waiting for it (void = "don't await"): returning this promise
      // would make the caller's onSuccess (open the new tab) wait for one more request.
      void queryClient.invalidateQueries({ queryKey: ['bases', 'detail', baseId] });
    },
  });
}