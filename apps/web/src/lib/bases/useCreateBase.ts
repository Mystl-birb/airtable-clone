import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';

// One hook for every "create a base" button (sidebar dialog, Home start card).
// After a success it marks the ['bases'] cache as stale, so HomeBases refetches and the new card appears first.
export function useCreateBase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await browserApi.bases.create({ body: {} });
      if (res.status !== 201) throw new Error('Could not create the base. Try again.');
      return res.body;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bases'] }),
  });
}