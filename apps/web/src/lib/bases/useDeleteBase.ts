import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BaseSummary } from '@airtable/contract';
import { useShowToast } from '@/components/ui/Snackbar';
import { browserApi } from '@/lib/api';
import { useRestoreBase } from './useRestoreBase';

// Move a base to the trash. Optimistic: the card disappears at once (airtable.com too), the request runs
// in the background, and a failure puts the list back. When the server says OK, the toast appears with UNDO
// (airtable.com shows it about a second later, after its server answers, so onSuccess, not onMutate).
// Call this in a component that stays on screen (HomeBases): the card itself is gone by the time UNDO is clicked.
export function useDeleteBase() {
  const queryClient = useQueryClient();
  const showToast = useShowToast();
  const restore = useRestoreBase();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await browserApi.bases.remove({ params: { id } });
      if (res.status !== 200) throw new Error('Could not delete the base.');
      return res.body;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['bases'] });
      const previous = queryClient.getQueryData<BaseSummary[]>(['bases']);
      queryClient.setQueryData<BaseSummary[]>(['bases'], (old) => old?.filter((b) => b.id !== id));
      return { previous };
    },
    onError: (_error, _id, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(['bases'], onMutateResult.previous);
    },
    onSuccess: (_base, id) => {
      showToast({
        message: 'Base moved to trash',
        hint: 'Press Ctrl-Z to undo.',
        actionLabel: 'undo',
        onAction: () => restore.mutate(id),
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}