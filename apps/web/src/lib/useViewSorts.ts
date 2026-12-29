import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sortParam, type FieldSummary, type FieldType, type SortSpec } from '@airtable/contract';
import { browserApi } from './api';

// Lesson 46: each view keeps its own sorts (airtable.com: view/applySorts). Key ['views', id, 'sorts'], next to
// lesson 45's ['views', id, 'columns'].
const sortsKey = (viewId: string) => ['views', viewId, 'sorts'];
const NO_SORTS: SortSpec[] = [];

export function useViewSorts(viewId: string | undefined) {
  return useQuery({
    queryKey: sortsKey(viewId ?? ''),
    enabled: !!viewId,
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.sorts({ params: { id: viewId! }, fetchOptions: { signal } });
      if (res.status === 404) return NO_SORTS; // a wrong view id: TableGate fixes the URL
      if (res.status !== 200) throw new Error('Could not load the sorts.');
      return res.body;
    },
  });
}

// The sorts of fields that still exist, the same as one text for the records API (param, '' = none), and the
// sorted field ids (the grid tints those columns). ready = the fields and the sorts are both known: the grid waits
// for it, so it doesn't load unsorted pages first and sorted ones a moment later.
export function useActiveSorts(fields: FieldSummary[] | undefined, viewId: string | undefined) {
  const { data, isError } = useViewSorts(viewId);
  return useMemo(() => {
    const ids = new Set((fields ?? []).map((f) => f.id));
    const sorts = (data ?? NO_SORTS).filter((s) => ids.has(s.fieldId));
    return {
      sorts,
      param: sortParam(sorts),
      sortedIds: new Set(sorts.map((s) => s.fieldId)) as ReadonlySet<string>,
      ready: fields !== undefined && (data !== undefined || isError),
    };
  }, [fields, data, isError]);
}

// Save the whole list. Optimistic: the popup and the grid change at once (the grid's page keys change with the
// sort, so the sorted pages load right away). scope: saves of the same view run one after another, so a slow
// answer can't land after a newer one and undo it.
export function useApplySorts(viewId: string | undefined) {
  const queryClient = useQueryClient();
  const key = sortsKey(viewId ?? '');
  return useMutation({
    scope: { id: `sorts-${viewId}` },
    mutationFn: async (sorts: SortSpec[]) => {
      const res = await browserApi.views.applySorts({ params: { id: viewId! }, body: { sorts } });
      if (res.status !== 200) throw new Error('Could not save the sort.');
      return res.body;
    },
    onMutate: async (sorts) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, sorts);
    },
    onSuccess: (sorts) => queryClient.setQueryData(key, sorts),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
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