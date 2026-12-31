import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orderFields, type FieldSummary, type ViewColumns } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Lesson 45: each view keeps which fields it hides and its own field order (airtable.com saves both per view:
// view/showOrHideColumns, view/showOrHideAllColumns, view/moveOverallColumns). Key ['views', id, 'columns'], next
// to lesson 37's ['views', id, 'columnWidths'].
const columnsKey = (viewId: string) => ['views', viewId, 'columns'];
const NONE: ViewColumns = { hiddenFieldIds: [], fieldOrder: [], frozenColumns: 1 };

export function useViewColumns(viewId: string | undefined) {
  return useQuery({
    queryKey: columnsKey(viewId ?? ''),
    enabled: !!viewId,
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.columns({ params: { id: viewId! }, fetchOptions: { signal } });
      if (res.status === 404) return NONE; // a wrong view id: TableGate fixes the URL
      if (res.status !== 200) throw new Error('Could not load the hidden fields.');
      return res.body;
    },
  });
}

// The table's fields in the view's order, split into all of them (the Hide fields list) and the shown ones (the
// grid's columns). useMemo: the same arrays until the fields or the view's settings change, so the grid's columns
// aren't rebuilt on every render.
export function useViewFields(fields: FieldSummary[] | undefined, viewId: string | undefined) {
  const { data } = useViewColumns(viewId);
  return useMemo(() => {
    const columns = data ?? NONE;
    const ordered = orderFields(fields ?? [], columns.fieldOrder);
    const hidden = new Set(columns.hiddenFieldIds);
    return { ordered, visible: ordered.filter((f) => !hidden.has(f.id)), hidden, frozenCount: columns.frozenColumns };
  }, [fields, data]);
}

// The three changes are optimistic: the cache gets the new lists at once (the grid and the switches move without
// waiting), the server's answer replaces them, and an error reloads them from the server.
function useColumnsMutation<T>(
  viewId: string | undefined,
  send: (viewId: string, body: T) => Promise<ViewColumns>,
  guess: (old: ViewColumns, body: T) => ViewColumns,
) {
  const queryClient = useQueryClient();
  const key = columnsKey(viewId ?? '');
  return useMutation({
    mutationFn: (body: T) => send(viewId!, body),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key }); // a load still on its way mustn't undo the guess
      queryClient.setQueryData<ViewColumns>(key, (old) => guess(old ?? NONE, body));
    },
    onSuccess: (columns) => queryClient.setQueryData(key, columns),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

// Hide (hidden: true) or show a list of fields: a switch, Hide all / Show all, the column menu's "Hide field"
export function useShowOrHide(viewId: string | undefined) {
  return useColumnsMutation<{ fieldIds: string[]; hidden: boolean }>(
    viewId,
    async (id, body) => {
      const res = await browserApi.views.showOrHide({ params: { id }, body });
      if (res.status !== 200) throw new Error('Could not hide the field.');
      return res.body;
    },
    (old, { fieldIds, hidden }) => ({
      ...old,
      hiddenFieldIds: hidden
        ? [...old.hiddenFieldIds, ...fieldIds.filter((f) => !old.hiddenFieldIds.includes(f))]
        : old.hiddenFieldIds.filter((f) => !fieldIds.includes(f)),
    }),
  );
}

// A row dropped at a new place in the Hide fields list. `order` = the non-primary field ids in their new order
// (what the list shows), used for the optimistic guess; the server gets the field and its index.
export function useMoveField(viewId: string | undefined) {
  return useColumnsMutation<{ fieldId: string; index: number; order: string[] }>(
    viewId,
    async (id, { fieldId, index }) => {
      const res = await browserApi.views.moveField({ params: { id }, body: { fieldId, index } });
      if (res.status !== 200) throw new Error('Could not move the field.');
      return res.body;
    },
    (old, { order }) => ({ ...old, fieldOrder: order }),
  );
}

// Lesson 46c: the frozen columns divider was dropped on another column edge (optimistic like the others: the
// columns freeze at once, the server's answer replaces the guess)
export function useFreezeColumns(viewId: string | undefined) {
  return useColumnsMutation<{ count: number }>(
    viewId,
    async (id, body) => {
      const res = await browserApi.views.freeze({ params: { id }, body });
      if (res.status !== 200) throw new Error('Could not freeze the columns.');
      return res.body;
    },
    (old, { count }) => ({ ...old, frozenColumns: count }),
  );
}
