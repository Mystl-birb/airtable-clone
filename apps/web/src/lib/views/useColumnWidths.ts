import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnWidths } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Lesson 37: each view keeps its own column widths ({fieldId: px}); a column not in it is DEFAULT_COLUMN_WIDTH.
// Key ['views', id, 'columnWidths']: per view, so two views of one table can have different widths (airtable.com
// saves them per view too: POST /view/viwX/resizeColumn).
const widthsKey = (viewId: string) => ['views', viewId, 'columnWidths'];

export function useColumnWidths(viewId: string) {
  return useQuery({
    queryKey: widthsKey(viewId),
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.columnWidths({ params: { id: viewId }, fetchOptions: { signal } });
      if (res.status === 404) return {}; // a wrong view id: TableGate fixes the URL, the grid just uses 180s
      if (res.status !== 200) throw new Error('Could not load the column widths.');
      return res.body.columnWidths;
    },
  });
}

// The end of a drag saves the column's new width. Optimistic: the cache gets the width at once (the grid already
// shows it), and on an error the cache is reloaded from the server.
export function useResizeColumn(viewId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ fieldId, width }: { fieldId: string; width: number }) => {
      const res = await browserApi.views.resizeColumn({ params: { id: viewId }, body: { fieldId, width } });
      if (res.status !== 200) throw new Error('Could not save the column width.');
      return res.body.columnWidths;
    },
    onMutate: ({ fieldId, width }) => {
      queryClient.setQueryData<ColumnWidths>(widthsKey(viewId), (old) => ({ ...old, [fieldId]: width }));
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: widthsKey(viewId) });
    },
  });
}