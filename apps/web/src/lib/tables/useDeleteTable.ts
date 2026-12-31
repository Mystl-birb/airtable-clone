import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Table ⌄ menu → Delete table (lesson 29b), optimistic like useRenameTable: the tab disappears at once and comes
// back if the server says no. If it was the open table, TableGate sees an unknown id and opens the first table.
export function useDeleteTable(baseId: string) {
  const queryClient = useQueryClient();
  const key = ['bases', 'detail', baseId];
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await browserApi.tables.remove({ params: { id } });
      if (res.status !== 200) throw new Error('Could not delete the table.');
      return res.body;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BaseDetail | null>(key);
      queryClient.setQueryData<BaseDetail | null>(key, (old) =>
        old ? { ...old, tables: old.tables.filter((t) => t.id !== id) } : old,
      );
      return { previous };
    },
    onError: (_error, _id, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(key, onMutateResult.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}