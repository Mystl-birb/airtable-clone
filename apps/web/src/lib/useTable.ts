import { useQuery } from '@tanstack/react-query';
import { browserApi } from './api';

// One table + its fields, in column order. Lesson 31: the toolbar's Hide fields / Group / Sort lists; lesson 32 will
// draw the grid's columns from it. Key ['tables', id]: its own family, apart from the base's ['bases', ...] keys.
// enabled: no request until the URL has a table id (the layout renders before TableGate fixes the URL).
// null = the API said 404 (deleted table or a wrong id).
export function useTable(id: string | undefined) {
  return useQuery({
    queryKey: ['tables', id],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.get({ params: { id: id! }, fetchOptions: { signal } });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load this table.');
      return res.body;
    },
    enabled: !!id,
  });
}