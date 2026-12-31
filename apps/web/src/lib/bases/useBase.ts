import { useQuery } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// One base + its tables, for the base page (lesson 28). Key ['bases', 'detail', id]: it starts with 'bases', so every
// invalidateQueries({ queryKey: ['bases'] }) after a rename / star refreshes it too. ('detail' keeps it apart from
// ['bases', 'trash'] and ['bases', 'search', q].)
// null = the API said 404 (someone else's base, in the trash, or a wrong id): the page shows a message instead of
// retrying 3 times like it does for a real error.
export function useBase(id: string) {
  return useQuery({
    queryKey: ['bases', 'detail', id],
    queryFn: async ({ signal }) => {
      const res = await browserApi.bases.get({ params: { id }, fetchOptions: { signal } });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load this base.');
      return res.body;
    },
  });
}