import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseDetail, BaseSummary } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Star / unstar. Optimistic like rename: the star turns yellow (and the sidebar updates) before the server answers.
// Since lesson 28 the base page's cache ['bases', 'detail', id] gets the same change (its settings popover has a star).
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
      const previousDetail = queryClient.getQueryData<BaseDetail | null>(['bases', 'detail', id]);
      const starredAt = starred ? new Date().toISOString() : null; // the server's time replaces it on refetch
      queryClient.setQueryData<BaseSummary[]>(['bases'], (old) =>
        old?.map((b) => (b.id === id ? { ...b, starredAt } : b)),
      );
      queryClient.setQueryData<BaseDetail | null>(['bases', 'detail', id], (old) => (old ? { ...old, starredAt } : old));
      return { previous, previousDetail };
    },
    onError: (_error, { id }, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(['bases'], onMutateResult.previous);
      if (onMutateResult?.previousDetail) queryClient.setQueryData(['bases', 'detail', id], onMutateResult.previousDetail);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}