import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail, BaseSummary } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Rename a base. "Optimistic": the new name shows at once (we edit the caches ourselves),
// the request runs in the background, and if it fails the old data is put back.
// Two caches hold the name: the Home list ['bases'] and, since lesson 28, the base page ['bases', 'detail', id].
export function useRenameBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const res = await browserApi.bases.rename({ params: { id }, body: { name } });
      if (res.status !== 200) throw new Error('Could not rename the base.');
      return res.body;
    },
    onMutate: async ({ id, name }) => {
      await queryClient.cancelQueries({ queryKey: ['bases'] }); // a refetch already on its way would overwrite us
      const previous = queryClient.getQueryData<BaseSummary[]>(['bases']);
      const previousDetail = queryClient.getQueryData<BaseDetail | null>(['bases', 'detail', id]);
      queryClient.setQueryData<BaseSummary[]>(['bases'], (old) =>
        old?.map((b) => (b.id === id ? { ...b, name } : b)),
      );
      // old is undefined when the base page was never opened, and null after a 404: leave those alone
      queryClient.setQueryData<BaseDetail | null>(['bases', 'detail', id], (old) => (old ? { ...old, name } : old));
      return { previous, previousDetail }; // handed to onError below
    },
    onError: (_error, { id }, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(['bases'], onMutateResult.previous);
      if (onMutateResult?.previousDetail) queryClient.setQueryData(['bases', 'detail', id], onMutateResult.previousDetail);
    },
    // Success or failure: ask the server for the real data once more (every key starting with 'bases')
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}