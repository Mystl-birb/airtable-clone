import { useQuery } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// The Trash dialog's list. Key ['bases', 'trash'] starts with 'bases' on purpose: deleting a base calls
// invalidateQueries({ queryKey: ['bases'] }), and that matches every key that STARTS with 'bases', so the Trash
// refreshes too. Python comparison: a cache where clearing "bases" also clears "bases/trash".
// gcTime 0: the cached list is thrown away as soon as the dialog closes, so every opening loads a fresh list
// (no flash of an old row that was restored last time).
export function useTrash() {
  return useQuery({
    queryKey: ['bases', 'trash'],
    queryFn: async () => {
      const res = await browserApi.bases.trash();
      if (res.status !== 200) throw new Error('Could not load the trash.');
      return res.body;
    },
    gcTime: 0,
  });
}
