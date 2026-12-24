import { useQuery } from '@tanstack/react-query';
import { browserApi } from './api';

// The Trash dialog's list. Key ['bases', 'trash'] starts with 'bases' on purpose: delete and restore already call
// invalidateQueries({ queryKey: ['bases'] }), and that matches every key that STARTS with 'bases', so the Trash
// refreshes too without any extra code. Python comparison: a cache where clearing "bases" also clears "bases/trash".
export function useTrash() {
  return useQuery({
    queryKey: ['bases', 'trash'],
    queryFn: async () => {
      const res = await browserApi.bases.trash();
      if (res.status !== 200) throw new Error('Could not load the trash.');
      return res.body;
    },
  });
}