import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// Top-bar search results for `q` (already debounced by the caller).
// - Key ['bases', 'search', q]: every search term is its own cache entry, so going back to an earlier term is
//   instant. It starts with 'bases', so the invalidate(['bases']) after create / rename / star / delete refreshes
//   open searches too.
// - enabled: no request for an empty search (the dialog shows "Recently opened" from useBases instead).
// - placeholderData: keepPreviousData: while "untitled" loads, keep showing the results for "untit" instead of
//   flashing back to the skeleton on every keystroke. isPending is true only before the FIRST answer.
// - signal: TanStack aborts the request when the key changes before it finishes (an outdated search).
export function useBaseSearch(q: string) {
  return useQuery({
    queryKey: ['bases', 'search', q],
    queryFn: async ({ signal }) => {
      const res = await browserApi.bases.search({ query: { q }, fetchOptions: { signal } });
      if (res.status !== 200) throw new Error('Search failed. Try again.');
      return res.body;
    },
    enabled: q !== '',
    placeholderData: keepPreviousData,
  });
}