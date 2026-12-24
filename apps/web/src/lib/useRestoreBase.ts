import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from './api';

// Take a base out of the trash: the toast's UNDO now, the Trash's Restore in lesson 24b.
// Not optimistic: the base is no longer in our ['bases'] list, so we simply refetch the list when the server is done.
export function useRestoreBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await browserApi.bases.restore({ params: { id }, body: {} });
      if (res.status !== 200) throw new Error('Could not restore the base.');
      return res.body;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}