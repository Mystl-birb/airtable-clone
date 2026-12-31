import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_HEADER_HEIGHT, type ColumnWidths } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Lesson 37: each view keeps its own column widths ({fieldId: px}); a column not in it is DEFAULT_COLUMN_WIDTH.
// Key ['views', id, 'columnWidths']: per view, so two views of one table can have different widths (airtable.com
// saves them per view too: POST /view/viwX/resizeColumn).
// Lesson 37b: the same answer also carries the header row's height (one for the whole row), so both come in one
// request; useColumnWidths / useHeaderHeight each `select` their part of it.
const widthsKey = (viewId: string) => ['views', viewId, 'columnWidths'];
type Sizes = { columnWidths: ColumnWidths; headerHeight: number };
const NO_SIZES: Sizes = { columnWidths: {}, headerHeight: DEFAULT_HEADER_HEIGHT };

function useViewSizes<T>(viewId: string, select: (sizes: Sizes) => T) {
  return useQuery({
    queryKey: widthsKey(viewId),
    queryFn: async ({ signal }): Promise<Sizes> => {
      const res = await browserApi.views.columnWidths({ params: { id: viewId }, fetchOptions: { signal } });
      if (res.status === 404) return NO_SIZES; // a wrong view id: TableGate fixes the URL, the grid uses defaults
      if (res.status !== 200) throw new Error('Could not load the column widths.');
      return res.body;
    },
    select,
  });
}

const pickWidths = (sizes: Sizes) => sizes.columnWidths;
const pickHeaderHeight = (sizes: Sizes) => sizes.headerHeight;

export function useColumnWidths(viewId: string) {
  return useViewSizes(viewId, pickWidths);
}

// The header row's height in px (DEFAULT_HEADER_HEIGHT until the answer is in)
export function useHeaderHeight(viewId: string) {
  return useViewSizes(viewId, pickHeaderHeight).data ?? DEFAULT_HEADER_HEIGHT;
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
      queryClient.setQueryData<Sizes>(widthsKey(viewId), (old = NO_SIZES) => ({
        ...old,
        columnWidths: { ...old.columnWidths, [fieldId]: width },
      }));
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: widthsKey(viewId) });
    },
  });
}

// Lesson 37b: the end of a drag on a header's bottom edge saves the whole header row's height. Optimistic too.
export function useResizeHeader(viewId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (height: number) => {
      const res = await browserApi.views.resizeHeader({ params: { id: viewId }, body: { height } });
      if (res.status !== 200) throw new Error('Could not save the header height.');
      return res.body.headerHeight;
    },
    onMutate: (height) => {
      queryClient.setQueryData<Sizes>(widthsKey(viewId), (old = NO_SIZES) => ({ ...old, headerHeight: height }));
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: widthsKey(viewId) });
    },
  });
}
