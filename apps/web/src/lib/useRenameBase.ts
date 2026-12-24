import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseSummary } from '@airtable/contract';
import { browserApi } from './api';

// Rename a base. "Optimistic": the new name shows at once (we edit the ['bases'] cache ourselves),
// the request runs in the background, and if it fails the old list is put back.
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
      queryClient.setQueryData<BaseSummary[]>(['bases'], (old) =>
        old?.map((b) => (b.id === id ? { ...b, name } : b)),
      );
      return { previous }; // handed to onError below
    },
    onError: (_error, _variables, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(['bases'], onMutateResult.previous);
    },
    // Success or failure: ask the server for the real list once more
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}