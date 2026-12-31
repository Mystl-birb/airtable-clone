import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// Take a base out of the trash: the toast's UNDO and the Trash dialog's Restore.
// Not optimistic: the base is no longer in our ['bases'] list, so Home refetches when the server is done.
// The Trash list is only marked stale, not refetched: airtable.com keeps the row on screen saying "Restored"
// until the dialog closes (the dialog refetches fresh every time it opens, see useTrash).
export function useRestoreBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await browserApi.bases.restore({ params: { id }, body: {} });
      if (res.status !== 200) throw new Error('Could not restore the base.');
      return res.body;
    },
    onSettled: async () => {
      // exact: true = only the Home list ['bases'], not every key that starts with 'bases'
      await queryClient.invalidateQueries({ queryKey: ['bases'], exact: true });
      // refetchType 'none' = mark stale, don't fetch now (so the "Restored" row stays visible)
      await queryClient.invalidateQueries({ queryKey: ['bases', 'trash'], refetchType: 'none' });
    },
  });
}
