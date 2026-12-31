import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sortParam, type FieldSummary, type FieldType, type SortSpec, type ViewSortState } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Lesson 46: each view keeps its own sorts (airtable.com: view/applySorts). Key ['views', id, 'sorts'], next to
// lesson 45's ['views', id, 'columns']. Lesson 46b: the cache holds { sorts, autoSort }.
const sortsKey = (viewId: string) => ['views', viewId, 'sorts'];
const NO_SORTS: SortSpec[] = [];
const NO_STATE: ViewSortState = { sorts: NO_SORTS, autoSort: true };

export function useViewSorts(viewId: string | undefined) {
  return useQuery({
    queryKey: sortsKey(viewId ?? ''),
    enabled: !!viewId,
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.sorts({ params: { id: viewId! }, fetchOptions: { signal } });
      if (res.status === 404) return NO_STATE; // a wrong view id: TableGate fixes the URL
      if (res.status !== 200) throw new Error('Could not load the sorts.');
      return res.body;
    },
  });
}

// The sorts of fields that still exist (the popup lists them), the switch, and what the GRID uses: one text for the
// records API (param, '' = none) and the sorted field ids (tinted columns). Lesson 46b: with the switch off the
// grid gets neither (measured: rows keep their order, no tint), but the popup still shows the sorts.
// ready = the fields and the sorts are both known: the grid waits for it, so it doesn't load unsorted pages first
// and sorted ones a moment later.
export function useActiveSorts(fields: FieldSummary[] | undefined, viewId: string | undefined) {
  const { data, isError } = useViewSorts(viewId);
  return useMemo(() => {
    const ids = new Set((fields ?? []).map((f) => f.id));
    const state = data ?? NO_STATE;
    const sorts = state.sorts.filter((s) => ids.has(s.fieldId));
    const live = state.autoSort ? sorts : NO_SORTS; // what the grid sorts by
    return {
      sorts,
      autoSort: state.autoSort,
      param: sortParam(live),
      sortedIds: new Set(live.map((s) => s.fieldId)) as ReadonlySet<string>,
      ready: fields !== undefined && (data !== undefined || isError),
    };
  }, [fields, data, isError]);
}

// Every change to a view's sort settings goes through the same scope: they run one after another, so a slow answer
// can't land after a newer one and undo it (and "Sort" runs after the last save of the list).
const sortScope = (viewId: string | undefined) => ({ id: `sorts-${viewId}` });

// Save the whole list. Optimistic: the popup and the grid change at once (the grid's page keys change with the
// sort, so the sorted pages load right away).
export function useApplySorts(viewId: string | undefined) {
  const queryClient = useQueryClient();
  const key = sortsKey(viewId ?? '');
  return useMutation({
    scope: sortScope(viewId),
    mutationFn: async (sorts: SortSpec[]) => {
      const res = await browserApi.views.applySorts({ params: { id: viewId! }, body: { sorts } });
      if (res.status !== 200) throw new Error('Could not save the sort.');
      return res.body;
    },
    onMutate: async (sorts) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<ViewSortState>(key, (old) => ({ ...(old ?? NO_STATE), sorts }));
    },
    onSuccess: (state) => queryClient.setQueryData(key, state),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

// Lesson 46b: "Automatically sort records" on / off (optimistic). Back on = the grid sorts again at once.
export function useAutoSort(viewId: string | undefined) {
  const queryClient = useQueryClient();
  const key = sortsKey(viewId ?? '');
  return useMutation({
    scope: sortScope(viewId),
    mutationFn: async (on: boolean) => {
      const res = await browserApi.views.autoSort({ params: { id: viewId! }, body: { on } });
      if (res.status !== 200) throw new Error('Could not change automatic sorting.');
      return res.body;
    },
    onMutate: async (on) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<ViewSortState>(key, (old) => ({ ...(old ?? NO_STATE), autoSort: on }));
    },
    onSuccess: (state) => queryClient.setQueryData(key, state),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

// Lesson 46b: the "Sort" button. The server rewrites the rows' order; then every cached page of the table is stale.
export function useSortOnce(tableId: string | undefined, viewId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    scope: sortScope(viewId),
    mutationFn: async () => {
      const res = await browserApi.views.sortOnce({ params: { id: viewId! }, body: {} });
      if (res.status !== 200) throw new Error('Could not sort the records.');
      return res.body;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] }),
  });
}

// The words for a field's two directions (moved here from FieldMenu: the Sort popup uses them too). Measured: a
// date-like field "Earliest → Latest" / "Latest → Earliest", a text field "A → Z" / "Z → A". Not measured (ours):
// numbers "1 → 9", selects "First → Last" (option order), a checkbox "☐ → ☑".
export function sortLabels(type: FieldType): [string, string] {
  if (type === 'date' || type === 'createdTime') return ['Earliest → Latest', 'Latest → Earliest'];
  if (type === 'number') return ['1 → 9', '9 → 1'];
  if (type === 'singleSelect' || type === 'multipleSelects') return ['First → Last', 'Last → First'];
  if (type === 'checkbox') return ['☐ → ☑', '☑ → ☐'];
  return ['A → Z', 'Z → A'];
}