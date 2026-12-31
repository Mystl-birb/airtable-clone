import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// "I just opened this base": the API sets lastOpenedAt = now. Afterwards only the Home list (['bases'], exact)
// is marked stale, so going back to Home shows "Opened just now" with this base first.
// Nothing to show on failure: the page works anyway, Home just keeps the older time.
export function useOpenBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await browserApi.bases.open({ params: { id }, body: {} });
      if (res.status !== 200) throw new Error('Could not mark the base as opened.');
      return res.body;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bases'], exact: true }),
  });
}