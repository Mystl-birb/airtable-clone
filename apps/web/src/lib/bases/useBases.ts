import { useQuery } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// The user's bases. One shared cache entry ['bases']: Home (cards/list) and the sidebar (Starred list) both
// read it, so the request runs once and a star / rename / create shows up in both places at the same time.
export function useBases() {
  return useQuery({
    queryKey: ['bases'],
    queryFn: async () => {
      const res = await browserApi.bases.list();
      if (res.status !== 200) throw new Error('Could not load your bases.');
      return res.body;
    },
  });
}