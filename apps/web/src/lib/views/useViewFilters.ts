import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NO_FILTERS, filterParam, filteredFieldIds, type FieldSummary, type ViewFilters } from '@airtable/contract';
import { todayIso } from '@/lib/format/dates';
import { browserApi } from '@/lib/api';

// Lesson 47a: each view keeps its own filter conditions. Key ['views', id, 'filters'], next to 'sorts'.
const filtersKey = (viewId: string) => ['views', viewId, 'filters'];

export function useViewFilters(viewId: string | undefined) {
  return useQuery({
    queryKey: filtersKey(viewId ?? ''),
    enabled: !!viewId,
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.filters({ params: { id: viewId! }, fetchOptions: { signal } });
      if (res.status === 404) return NO_FILTERS; // a wrong view id: TableGate fixes the URL
      if (res.status !== 200) throw new Error('Could not load the filters.');
      return res.body;
    },
  });
}

// filters = everything the popup shows (half-made ones too); param = what the GRID sends ('' = none);
// filteredIds = the fields of working conditions (tinted columns, the toolbar label). ready: like useActiveSorts.
export function useActiveFilters(fields: FieldSummary[] | undefined, viewId: string | undefined) {
  const { data, isError } = useViewFilters(viewId);
  return useMemo(() => {
    const filters = data ?? NO_FILTERS;
    const list = fields ?? [];
    return {
      filters,
      // lesson 47b: today goes in when a relative date ("today", "the past week") is used
      param: filterParam(filters, list, todayIso()),
      filteredIds: filteredFieldIds(filters, list),
      ready: fields !== undefined && (data !== undefined || isError),
    };
  }, [fields, data, isError]);
}

// Save the whole list. Optimistic: the popup and the grid change at once (the grid's page keys change with the
// filter, so the filtered pages load right away). One scope = saves run in order. The answer is NOT written
// back: it equals what was sent, and writing it could undo a newer optimistic change that is still queued.
export function useApplyFilters(viewId: string | undefined) {
  const queryClient = useQueryClient();
  const key = filtersKey(viewId ?? '');
  return useMutation({
    scope: { id: `filters-${viewId}` },
    mutationFn: async (filters: ViewFilters) => {
      const res = await browserApi.views.applyFilters({ params: { id: viewId! }, body: { filters } });
      if (res.status !== 200) throw new Error('Could not save the filter.');
      return res.body;
    },
    onMutate: async (filters) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<ViewFilters>(key, filters);
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}