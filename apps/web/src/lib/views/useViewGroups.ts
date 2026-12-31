import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sortParam, type FieldSummary, type GroupSpec } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// Lesson 48: each view keeps its own group levels (airtable.com: view/updateGroupLevels saves the whole list).
// Key ['views', id, 'groups'], next to the sorts and filters.
const groupsKey = (viewId: string) => ['views', viewId, 'groups'];
const NO_GROUPS: GroupSpec[] = [];

export function useViewGroups(viewId: string | undefined) {
  return useQuery({
    queryKey: groupsKey(viewId ?? ''),
    enabled: !!viewId,
    queryFn: async ({ signal }) => {
      const res = await browserApi.views.groups({ params: { id: viewId! }, fetchOptions: { signal } });
      if (res.status === 404) return NO_GROUPS; // a wrong view id: TableGate fixes the URL
      if (res.status !== 200) throw new Error('Could not load the groups.');
      return res.body;
    },
  });
}

// The levels of fields that still exist, and what the GRID uses: one text for the records API (param, '' = not
// grouped; the grid puts it in front of the sorts) and the grouped field ids (tinted columns). ready = the fields
// and the levels are both known (the grid waits, so it never loads ungrouped pages first).
export function useActiveGroups(fields: FieldSummary[] | undefined, viewId: string | undefined) {
  const { data, isError } = useViewGroups(viewId);
  return useMemo(() => {
    const ids = new Set((fields ?? []).map((f) => f.id));
    const groups = (data ?? NO_GROUPS).filter((g) => ids.has(g.fieldId));
    return {
      groups,
      param: sortParam(groups),
      groupedIds: new Set(groups.map((g) => g.fieldId)) as ReadonlySet<string>,
      ready: fields !== undefined && (data !== undefined || isError),
    };
  }, [fields, data, isError]);
}

// Save the whole list. Optimistic (the popup and the grid change at once); one scope, so saves run in order.
export function useApplyGroups(viewId: string | undefined) {
  const queryClient = useQueryClient();
  const key = groupsKey(viewId ?? '');
  return useMutation({
    scope: { id: `groups-${viewId}` },
    mutationFn: async (groups: GroupSpec[]) => {
      const res = await browserApi.views.applyGroups({ params: { id: viewId! }, body: { groups } });
      if (res.status !== 200) throw new Error('Could not save the groups.');
      return res.body;
    },
    onMutate: async (groups) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, groups);
    },
    onSuccess: (groups) => queryClient.setQueryData(key, groups),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

// The groups of the grid (values, counts, sums), for its group headers. Kept apart from the record pages (key
// ['tables', id, 'groups', ...]): the record mutations rewrite every cached PAGE under ['tables', id, 'records'].
// Instead of each mutation also refreshing this, it reloads whenever the first records page changes (`version` =
// that page's dataUpdatedAt): every add, edit and delete ends with the pages loading again (or written by hand).
// keepPreviousData: the old headers stay while new ones load (no flash).
export function useGroupList(tableId: string, groups: string, filter: string, enabled: boolean, version: number) {
  const query = useQuery({
    queryKey: ['tables', tableId, 'groups', groups, filter],
    enabled: enabled && groups !== '',
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.groups({
        params: { id: tableId },
        query: { groups, filter: filter || undefined },
        fetchOptions: { signal },
      });
      if (res.status !== 200) throw new Error('Could not load the groups.');
      return res.body;
    },
  });
  const { refetch } = query;
  const seen = useRef(version);
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    if (enabled && groups !== '') void refetch();
  }, [version, enabled, groups, refetch]);
  return groups === '' ? undefined : query.data; // not grouped: no (left-over) headers
}

// ---- Collapsed groups (ours: client-only, per view, kept while the page is open; airtable.com's persistence not
// captured). "Collapse all" must not list every group, so like the ticked rows (lesson 39) it's a flag + exceptions:
// all = every group collapsed EXCEPT the keys; otherwise only the keys are collapsed. A group's key = its values from
// the outermost level down to its own (JSON). A tiny store shared by the grid and the Group popup
// (useSyncExternalStore = React's way to read a value that lives outside React). ----
export type Collapsed = { all: boolean; keys: ReadonlySet<string> };
const EXPANDED: Collapsed = { all: false, keys: new Set() };
const collapsedByView = new Map<string, Collapsed>();
const listeners = new Set<() => void>();

function setCollapsed(viewId: string, next: Collapsed) {
  collapsedByView.set(viewId, next);
  listeners.forEach((l) => l());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const isCollapsed = (state: Collapsed, key: string) => state.all !== state.keys.has(key);

export function useCollapsedGroups(viewId: string) {
  const state = useSyncExternalStore(
    subscribe,
    () => collapsedByView.get(viewId) ?? EXPANDED,
    () => EXPANDED,
  );
  return useMemo(
    () => ({
      state,
      toggle: (key: string) => {
        const keys = new Set(state.keys);
        if (keys.has(key)) keys.delete(key);
        else keys.add(key);
        setCollapsed(viewId, { all: state.all, keys });
      },
      collapseAll: () => setCollapsed(viewId, { all: true, keys: new Set() }),
      expandAll: () => setCollapsed(viewId, EXPANDED),
    }),
    [state, viewId],
  );
}
