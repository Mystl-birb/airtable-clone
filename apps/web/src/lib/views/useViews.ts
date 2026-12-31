import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { BaseDetail, ViewSummary, ViewType } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// The view sidebar's four actions (lesson 30b). The views live in the base page's cache
// ['bases', 'detail', baseId] (base → tables → views), like the table tabs, so every hook changes that one entry.
// Create and Duplicate wait for the server (the new view's id comes from it, and the page opens that view);
// Rename and Delete are optimistic, with the old data put back if the request fails.

// Change the views of one table inside the cache; returns what was there before (for the rollback)
function changeViews(
  queryClient: QueryClient,
  baseId: string,
  tableId: string,
  change: (views: ViewSummary[]) => ViewSummary[],
) {
  const key = ['bases', 'detail', baseId];
  const previous = queryClient.getQueryData<BaseDetail | null>(key);
  queryClient.setQueryData<BaseDetail | null>(key, (old) =>
    old
      ? { ...old, tables: old.tables.map((t) => (t.id === tableId ? { ...t, views: change(t.views) } : t)) }
      : old,
  );
  return previous;
}

// Create new... → Grid → "Create new view": the new view is added to the cache BEFORE the caller opens it, so
// TableGate (which sends unknown view ids to the first view) already knows its id.
export function useCreateView(baseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tableId, name, type }: { tableId: string; name: string; type: ViewType }) => {
      const res = await browserApi.views.create({ params: { tableId }, body: { name, type } });
      if (res.status !== 201) throw new Error('Could not create the view.');
      return res.body;
    },
    onSuccess: (view, { tableId }) => {
      changeViews(queryClient, baseId, tableId, (views) => [...views, view]);
      void queryClient.invalidateQueries({ queryKey: ['bases', 'detail', baseId] }); // void: don't wait for it
    },
  });
}

// View menu → Duplicate view: same as create, the copy goes to the end
export function useDuplicateView(baseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { tableId: string; id: string }) => {
      const res = await browserApi.views.duplicate({ params: { id }, body: {} });
      if (res.status !== 201) throw new Error('Could not duplicate the view.');
      return res.body;
    },
    onSuccess: (view, { tableId }) => {
      changeViews(queryClient, baseId, tableId, (views) => [...views, view]);
      void queryClient.invalidateQueries({ queryKey: ['bases', 'detail', baseId] });
    },
  });
}

// Rename: the new name shows at once (sidebar row and header)
export function useRenameView(baseId: string) {
  const queryClient = useQueryClient();
  const key = ['bases', 'detail', baseId];
  return useMutation({
    mutationFn: async ({ id, name }: { tableId: string; id: string; name: string }) => {
      const res = await browserApi.views.rename({ params: { id }, body: { name } });
      if (res.status !== 200) throw new Error('Could not rename the view.');
      return res.body;
    },
    onMutate: async ({ tableId, id, name }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = changeViews(queryClient, baseId, tableId, (views) =>
        views.map((v) => (v.id === id ? { ...v, name } : v)),
      );
      return { previous };
    },
    onError: (_error, _vars, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(key, onMutateResult.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

// Delete: the row disappears at once. If it was the open view, TableGate sees an unknown view id and opens the
// table's first view (airtable.com does the same).
export function useDeleteView(baseId: string) {
  const queryClient = useQueryClient();
  const key = ['bases', 'detail', baseId];
  return useMutation({
    mutationFn: async ({ id }: { tableId: string; id: string }) => {
      const res = await browserApi.views.remove({ params: { id } });
      if (res.status !== 200) throw new Error('Could not delete the view.');
      return res.body;
    },
    onMutate: async ({ tableId, id }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = changeViews(queryClient, baseId, tableId, (views) => views.filter((v) => v.id !== id));
      return { previous };
    },
    onError: (_error, _vars, onMutateResult) => {
      if (onMutateResult?.previous) queryClient.setQueryData(key, onMutateResult.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}