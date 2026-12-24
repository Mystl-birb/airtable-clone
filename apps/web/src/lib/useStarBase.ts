import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseSummary } from '@airtable/contract';
import { browserApi } from './api';

// Star / unstar. Optimistic like rename: the star turns yellow (and the sidebar updates) before the server answers.
export function useStarBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, starred }: { id: string; starred: boolean }) => {
      const res = await browserApi.bases.star({ params: { id }, body: { starred } });
      if (res.status !== 200) throw new Error('Could not update the star.');
      return res.body;
    },
    onMutate: async ({ id, starred }) => {
      await queryClient.cancelQueries({ queryKey: ['bases'] });
      const previous = queryClient.getQueryData<BaseSummary[]>(['bases']);
      const starredAt = starred ? new Date().toISOString() : null; // the server's time replaces it on refetch
      queryClient.setQueryData<BaseSummary[]>(['bases'], (old) =>
        old?.map((b) => (b.id === id ? { ...b, starredAt } : b)),
      );
      return { previous };
    },
    onError: (_error, _variables, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(['bases'], onMutateResult.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}