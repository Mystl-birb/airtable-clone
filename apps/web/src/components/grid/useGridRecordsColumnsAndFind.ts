// The grid's data, three hooks (split out of Grid.tsx):
// - useGridRecordPagesAndScrolling: sort / filter / groups, the record pages, TanStack Virtual (which rows are drawn)
// - useGridTanstackTableColumns: TanStack Table (one column per shown field, widths, frozen columns)
// - useGridFindInViewMatches: lesson 49's find-in-view matches (which rows / headers match, the current one)
import { useLayoutEffect, useMemo, useEffect, type RefObject, createElement, useRef, useState } from 'react';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  type FieldSummary,
  type RecordRow,
  DEFAULT_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
} from '@airtable/contract';
import { ROW_PX, useRowHeight } from '@/lib/records/rowHeight';
import { useActiveSorts } from '@/lib/views/useViewSorts';
import { useActiveFilters } from '@/lib/views/useViewFilters';
import { useActiveGroups, useCollapsedGroups, useGroupList } from '@/lib/views/useViewGroups';
import { buildGroupLayout } from '@/lib/views/groupLayout';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { PAGE_SIZE, recordPageQuery, type RecordQuery } from '@/lib/records/useRecords';
import {
  BOTTOM_ROOM,
  OVERSCAN,
  SETTLE_MS,
  pageData,
  ACTIONS_WIDTH,
  type Popped,
} from './gridConstantsAndTypes';
import { createColumnHelper, getCoreRowModel, useReactTable, type ColumnSizingState } from '@tanstack/react-table';
import { useColumnWidths, useResizeColumn } from '@/lib/views/useColumnWidths';
import { GridCell } from './GridCell';
import { GridColumnHeaderCell } from './GridHeaderRowsAndLineRenderers';
import { reportFind, useFindState, useSearchRows, type FindMatch } from '@/lib/views/useFindInView';

// The grid's records and scrolling (split out of Grid.tsx): the view's sort / filter / groups, the first page (the
// total), the group layout (lesson 48), TanStack Virtual (only the rows on screen are drawn) and the pages under the
// drawn rows (lesson 33: fetched once the scroll has settled). Returns recordAt(index) for the drawn rows.
export function useGridRecordPagesAndScrolling({
  tableId,
  viewId,
  tableFields,
  scrollRef,
  scrollTarget,
  headHeight,
}: {
  tableId: string;
  viewId: string;
  tableFields: FieldSummary[] | undefined;
  headHeight: number; // the sticky header row's height (32 unless the view's header was dragged taller)
  scrollRef: RefObject<HTMLDivElement | null>;
  scrollTarget: { index: number } | null; // after an add: the row to bring into view
}) {
  // Lesson 46: the view's sorts ('' = none) go into every page request and its cache key; sortedIds = the columns
  // to tint. Pages load only once the sorts are known (sortsReady), so an unsorted list never flashes first.
  const { param: sortOnly, sortedIds, ready: sortsReady } = useActiveSorts(tableFields, viewId);
  // Lesson 48: the view's group levels. Grouping = sorting by the group fields FIRST (the rows of a group come
  // together), so the records API simply gets them in front of the sorts: one order for the pages, deleting rows,
  // a new row's place and the "Row filtered" row. groupedIds = the columns to tint.
  const { groups, param: groupParam, groupedIds, ready: groupsReady } = useActiveGroups(tableFields, viewId);
  const sort = groupParam && sortOnly ? `${groupParam},${sortOnly}` : groupParam || sortOnly;
  // Lesson 47a: the view's filter, the same way; recordQuery = both, for every page request and its cache key
  const { param: filter, filteredIds, ready: filtersReady } = useActiveFilters(tableFields, viewId);
  const recordQuery = useMemo(() => ({ sort, filter }), [sort, filter]);
  const queryReady = sortsReady && filtersReady && groupsReady;
  const rowHeightName = useRowHeight();
  const rowHeight = ROW_PX[rowHeightName];

  // keepPreviousData: while a new sort's first page loads, the old one (and its total) stays, so the grid keeps
  // its height and scroll position instead of jumping to the empty "loading" state
  const firstPage = useQuery({
    ...recordPageQuery(tableId, 0, recordQuery),
    enabled: queryReady,
    placeholderData: keepPreviousData,
  });
  const total = firstPage.data?.total ?? 0;
  // Lesson 48: the groups (values, counts, sums) and the collapsed ones → the grid's lines (groupLayout.ts).
  // null = not grouped: line i is simply row i, as before.
  const groupList = useGroupList(tableId, groupParam, filter, queryReady, firstPage.dataUpdatedAt);
  const collapse = useCollapsedGroups(viewId);
  const layout = useMemo(
    () =>
      groupList && groups.length
        ? buildGroupLayout(groupList.groups, groups, total, ROW_PX[rowHeightName], collapse.state)
        : null,
    [groupList, groups, total, rowHeightName, collapse.state],
  );
  // a record's line (-1 = in a collapsed group)
  const toLine = (index: number) => (layout ? (layout.rowLine[index] ?? -1) : index);

  const virtualizer = useVirtualizer({
    count: layout ? layout.lines.length : total,
    getScrollElement: () => scrollRef.current,
    // every row has the same height: no measuring needed. Lesson 48: grouped, each line has its own (headers 48,
    // "+" rows 31, gaps 9), known in advance too.
    estimateSize: (i) => (layout ? (layout.lines[i]?.size ?? rowHeight) : rowHeight),
    overscan: OVERSCAN,
    scrollMargin: headHeight,
    scrollPaddingStart: headHeight, // a row scrolled into view from above stops under the sticky header
    scrollPaddingEnd: BOTTOM_ROOM,
  });
  // A new row height (toolbar) = every row's position changes: drop the old positions. Lesson 48: so does a new
  // group layout (before drawing: useLayoutEffect, else one frame shows the lines at the old places).
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rowHeight, layout]);

  // After an add: align 'auto' = scroll only if the row isn't already in view (then it lands at the bottom, with
  // BOTTOM_ROOM under it). Runs after the render that already has the new total, so the virtualizer knows the row.
  useEffect(() => {
    const line = scrollTarget ? toLine(scrollTarget.index) : -1;
    if (line >= 0) virtualizer.scrollToIndex(line, { align: 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only for a new target
  }, [scrollTarget, virtualizer]);

  const items = virtualizer.getVirtualItems(); // the rows to draw now, each with its index and pixel position
  // The record indexes of the first and last drawn rows (lesson 48: grouped, the drawn lines also hold headers,
  // "+" rows and gaps, which have none)
  let firstIndex = 0;
  let lastIndex = -1;
  for (const item of items) {
    const line = layout ? layout.lines[item.index] : null;
    const index = line ? (line.kind === 'row' ? line.index : -1) : item.index;
    if (index < 0) continue;
    if (lastIndex < 0) firstIndex = index;
    lastIndex = index;
  }

  // The pages under the drawn rows (usually 1, at most 2). All of them are READ from the cache at once, but only
  // fetched when they are still the visible pages SETTLE_MS later (enabled: false still returns cached data).
  const pagesKey =
    lastIndex < 0 ? '' : `${Math.floor(firstIndex / PAGE_SIZE)}-${Math.floor(Math.max(lastIndex, 0) / PAGE_SIZE)}`;
  const settledKey = useDebouncedValue(pagesKey, SETTLE_MS);
  const pages = useMemo(() => {
    if (!pagesKey) return [];
    const [from, to] = pagesKey.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }, [pagesKey]);
  const loaded = useQueries({
    queries: pages.map((page) => ({
      ...recordPageQuery(tableId, page, recordQuery),
      enabled: pagesKey === settledKey && queryReady,
    })),
    combine: pageData,
  });

  // The records of the drawn rows that have loaded. Only these ~50 go to TanStack Table, never all 100k.
  const recordAt = useMemo(() => {
    const byPage = new Map(pages.map((page, i) => [page, loaded[i]?.records]));
    return (index: number): RecordRow | undefined => byPage.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
  }, [pages, loaded]);

  // Lesson 47c/48: the top of a record's row in the scroll box (the "Row filtered" row floats half a row above it).
  // From the virtualizer's own measurements, so it's right with group headers in between too. index = total (a new
  // row past the end): under the last line.
  function rowTop(index: number) {
    const line = toLine(index);
    const measured = line >= 0 ? virtualizer.measurementsCache[line] : undefined;
    if (measured) return measured.start;
    if (!layout) return headHeight + index * rowHeight;
    const last = virtualizer.measurementsCache[layout.lines.length - 1];
    return last ? last.end : headHeight;
  }

  return {
    sortedIds,
    groups,
    groupedIds,
    filter,
    filteredIds,
    recordQuery,
    queryReady,
    rowHeight,
    firstPage,
    total,
    collapse,
    layout,
    toLine,
    virtualizer,
    items,
    firstIndex,
    lastIndex,
    recordAt,
    rowTop,
  };
}

// TanStack Table in the grid (split out of Grid.tsx): one column per shown field, the drawn rows' records as its
// data, column widths (lesson 37: dragged live, saved per view) and the frozen columns (lesson 46c).
const column = createColumnHelper<RecordRow>();

export function useGridTanstackTableColumns({
  tableId,
  viewId,
  fields,
  savedFrozen,
  recordAt,
  firstIndex,
  lastIndex,
  popped,
}: {
  tableId: string;
  viewId: string;
  fields: FieldSummary[]; // the view's shown fields, in its order
  savedFrozen: number;
  recordAt: (index: number) => RecordRow | undefined;
  firstIndex: number;
  lastIndex: number;
  popped: Popped | null;
}) {
  // Column widths: the saved ones (per view) with the widths changed on this page on top. `draft` is what
  // TanStack Table changes while a column is dragged; it stays, so the column doesn't jump back while saving.
  const { data: savedWidths } = useColumnWidths(viewId);
  const resizeColumn = useResizeColumn(viewId);
  const [draft, setDraft] = useState<ColumnSizingState>({});
  const columnSizing = useMemo(() => ({ ...savedWidths, ...draft }), [savedWidths, draft]);

  // Lesson 47c: the "Row filtered" record goes to TanStack Table too (it is no longer in any page), so its row has
  // cells like the others. Not twice: until the pages reload it is still in them.
  const windowRecords = useMemo(() => {
    const list: RecordRow[] = [];
    for (let i = firstIndex; i <= lastIndex; i++) {
      const record = recordAt(i);
      if (record) list.push(record);
    }
    if (popped && !list.some((r) => r.id === popped.record.id)) list.push(popped.record);
    return list;
  }, [recordAt, firstIndex, lastIndex, popped]);

  // useMemo: a new columns array on every render would make TanStack Table rebuild its columns every time.
  // Each column closes over its field, so the header and the cells know the field's name, type and options.
  // Lesson 45: only the view's shown fields, in the view's order (useViewFields), become columns. Everything else
  // (keyboard order, fieldsById, the frozen primary) works on these, so a hidden field is simply not there.
  const columns = useMemo(
    () =>
      fields.map((field) =>
        // lesson 44b: a created time column shows the record's own createdAt (nothing is stored in its cells)
        column.accessor((record) => (field.type === 'createdTime' ? record.createdAt : record.cells[field.id]), {
          id: field.id,
          size: DEFAULT_COLUMN_WIDTH, // a column not in the saved widths
          minSize: MIN_COLUMN_WIDTH,
          maxSize: MAX_COLUMN_WIDTH,
          header: () => createElement(GridColumnHeaderCell, { field }),
          cell: (ctx) => createElement(GridCell, { tableId, field, value: ctx.getValue() }),
        }),
      ),
    [fields, tableId],
  );

  // getRowId: rows are found by record id (rowsById) because a drawn row's place in windowRecords isn't its index.
  // Column sizing: 'onChange' = the widths change while dragging (not only when the mouse is let go), like
  // airtable.com. state.columnSizing = the widths we give it; onColumnSizingChange = TanStack asking to change them
  // (an updater function, like React's setState(old => new)), which goes into the draft.
  const grid = useReactTable({
    data: windowRecords,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (record) => record.id,
    columnResizeMode: 'onChange',
    state: { columnSizing },
    onColumnSizingChange: (updater) =>
      setDraft((old) => (typeof updater === 'function' ? updater({ ...savedWidths, ...old }) : updater)),
  });
  // The end of a drag: TanStack's columnSizingInfo.isResizingColumn goes from the column's id back to false.
  // The ref remembers the id from the render before, so this effect sees that change and saves the width once.
  // getSize() keeps it between the min and max (the raw drag value can go past them); whole pixels, as saved.
  const resizingId = grid.getState().columnSizingInfo.isResizingColumn;
  const lastResizingId = useRef<string | false>(false);
  useEffect(() => {
    const endedId = lastResizingId.current;
    lastResizingId.current = resizingId;
    if (!endedId || resizingId) return;
    const width = Math.round(grid.getColumn(endedId)?.getSize() ?? DEFAULT_COLUMN_WIDTH);
    if (width === (savedWidths?.[endedId] ?? DEFAULT_COLUMN_WIDTH)) return; // a click, or dragged back
    resizeColumn.mutate(
      { fieldId: endedId, width },
      // not saved: drop it from the draft, so the column goes back to the saved width
      {
        onError: () =>
          setDraft((old) => {
            const next = { ...old };
            delete next[endedId];
            return next;
          }),
      },
    );
  }, [resizingId, grid, savedWidths, resizeColumn]);
  const columnWidth = (fieldId: string) => grid.getColumn(fieldId)?.getSize() ?? DEFAULT_COLUMN_WIDTH;

  // Lesson 46c: the frozen columns = the first frozenCount shown columns (Name is always first, so at least 1; never
  // more than there are). frozenLeft: each frozen column's sticky `left` = 84 + the widths of the frozen ones before
  // it. freezeEdges[k - 1]: where the frozen part would end with k columns frozen (the divider snaps to these).
  // Worked out on every render: widths change live while a column is resized, and it's one loop over ~10 columns.
  const frozenCount = Math.min(Math.max(savedFrozen, 1), Math.max(fields.length, 1));
  const frozenLeft = new Map<string, number>();
  const freezeEdges: number[] = [];
  let frozenX = ACTIONS_WIDTH;
  for (const f of fields) {
    if (frozenLeft.size < frozenCount) frozenLeft.set(f.id, frozenX);
    frozenX += columnWidth(f.id);
    freezeEdges.push(frozenX - 1); // - 1: the last frozen column covers the next one's first px (margin-right -1)
  }
  const lastFrozenId = fields[frozenCount - 1]?.id;
  const frozenWidth = frozenLeft.size ? freezeEdges[frozenCount - 1] + 1 - ACTIONS_WIDTH : 0;

  return {
    grid,
    resizingId,
    rowsById: grid.getRowModel().rowsById,
    columnWidth,
    frozenCount,
    frozenLeft,
    freezeEdges,
    lastFrozenId,
    frozenWidth,
  };
}

// Lesson 49: Find in view, the grid's side (split out of Grid.tsx). The find bar keeps its text in the find store;
// the API says which rows match (in this view's order: the same sort + filter as the pages). Every match in order:
// matching field NAMES first (airtable.com counts the header first), then each row's matching cells in column order.
// Hidden fields don't count. reportFind tells the bar how many there are ("N of M"); the bar moves `current`.
export function useGridFindInViewMatches({
  tableId,
  viewId,
  fields,
  recordQuery,
  queryReady,
  version,
}: {
  tableId: string;
  viewId: string;
  fields: FieldSummary[];
  recordQuery: RecordQuery;
  queryReady: boolean;
  version: number; // page 0's dataUpdatedAt: the search reloads with it
}) {
  const find = useFindState(viewId);
  const search = useSearchRows(tableId, find.query, recordQuery, queryReady, version);
  const findMatches = useMemo(() => {
    const text = search.text.toLowerCase();
    if (!text) return [];
    const column = new Map(fields.map((f, i) => [f.id, i]));
    const list: FindMatch[] = fields
      .filter((f) => f.name.toLowerCase().includes(text))
      .map((f) => ({ index: null, fieldId: f.id }));
    for (const row of search.data?.rows ?? []) {
      const ids = row.fieldIds.filter((id) => column.has(id)).sort((a, b) => column.get(a)! - column.get(b)!);
      for (const fieldId of ids) list.push({ index: row.index, fieldId });
    }
    return list;
  }, [search.text, search.data, fields]);
  // the same matches as lookups for drawing: row index → its matching columns, and the matching headers
  const { foundRows, foundHeaders } = useMemo(() => {
    const rows = new Map<number, Set<string>>();
    const headers = new Set<string>();
    for (const m of findMatches) {
      if (m.index === null) {
        headers.add(m.fieldId);
        continue;
      }
      let set = rows.get(m.index);
      if (!set) rows.set(m.index, (set = new Set()));
      set.add(m.fieldId);
    }
    return { foundRows: rows, foundHeaders: headers };
  }, [findMatches]);
  const currentMatch: FindMatch | undefined = findMatches[find.current];
  const truncated = !!search.data?.truncated;
  useEffect(() => {
    reportFind(viewId, findMatches.length, search.loading, truncated);
  }, [viewId, findMatches.length, search.loading, truncated]);

  return { findText: search.text, foundRows, foundHeaders, currentMatch };
}
