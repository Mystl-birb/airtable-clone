import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Rename a table, optimistically (like useRenameBase): the tab shows the new name at once, the old base page
// data is put back if the request fails, and the page asks the server again either way.
// The tab names live in the base page's cache ['bases', 'detail', baseId] (the base + its tables).
export function useRenameTable(baseId: string) {
  const queryClient = useQueryClient();
  const key = ['bases', 'detail', baseId];
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const res = await browserApi.tables.rename({ params: { id }, body: { name } });
      if (res.status !== 200) throw new Error('Could not rename the table.');
      return res.body;
    },
    onMutate: async ({ id, name }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BaseDetail | null>(key);
      queryClient.setQueryData<BaseDetail | null>(key, (old) =>
        old ? { ...old, tables: old.tables.map((t) => (t.id === id ? { ...t, name } : t)) } : old,
      );
      return { previous };
    },
    onError: (_error, _vars, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(key, onMutateResult.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}