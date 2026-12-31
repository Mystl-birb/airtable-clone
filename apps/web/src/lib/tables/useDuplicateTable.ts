import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Table ⌄ menu → Duplicate table (lesson 29b). Like useCreateTable: wait for the server (it makes the new id),
// add the copy's tab to the base page's cache at once, then refetch the real list without waiting.
export function useDuplicateTable(baseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, records }: { id: string; records: boolean }) => {
      const res = await browserApi.tables.duplicate({ params: { id }, body: { records } });
      if (res.status !== 201) throw new Error('Could not duplicate the table.');
      return res.body;
    },
    onSuccess: (table) => {
      queryClient.setQueryData<BaseDetail | null>(['bases', 'detail', baseId], (old) =>
        old ? { ...old, tables: [...old.tables, table] } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['bases', 'detail', baseId] });
    },
  });
}