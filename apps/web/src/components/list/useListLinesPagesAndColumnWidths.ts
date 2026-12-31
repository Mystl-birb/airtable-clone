// The List view's sizes and data (lesson 51, split out of ListView.tsx): the measured line sizes, the list's lines
// built from the grid's group layout, and useListLinesPagesAndColumnWidths (pages, TanStack Virtual, column widths).
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH, type RecordPage, type RecordRow } from '@airtable/contract';
import { useColumnWidths, useResizeColumn } from '@/lib/views/useColumnWidths';
import { useViewFields } from '@/lib/views/useViewColumns';
import { useActiveSorts } from '@/lib/views/useViewSorts';
import { useActiveFilters } from '@/lib/views/useViewFilters';
import { useActiveGroups, useCollapsedGroups, useGroupList } from '@/lib/views/useViewGroups';
import { buildGroupLayout, type GroupHead } from '@/lib/views/groupLayout';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { PAGE_SIZE, recordPageQuery } from '@/lib/records/useRecords';
import { useTable } from '@/lib/tables/useTable';

const ROW = 39; // a row: 38 + its 0.7 line (measured: rows 39 apart)

const COLS = 28.7; // the header line at the top: 24 + 4 under it + the line

const GROUP_COLS = 44.7; // a group's header line: 16 above it, then the same

const GROUP_HEAD = 70; // a group header: 16 + the field name (18) + the value row (30) + 6

const ADD = 34; // "+ Add record"

const TOP = 16; // the list's own padding above the first line

export const GUTTER = 76; // 8 + the checkbox block (66) + 2: where the first column starts

export const INDENT = 20; // each group level pushes the rows right (measured: 76 → 96)

const LIST_WIDTH = 160; // a column's width in a list until it is resized (measured: the primary 160; ours for the rest)

const OVERSCAN = 10;

const SETTLE_MS = 150;

// The list's lines: the grid's group layout (lesson 48) turned into list sizes, with a header line under the top or
// under each innermost group header, and "+ Add record" after the last row (ungrouped) or each group.
export type Line =
  | { kind: 'cols'; size: number; level: number }
  | { kind: 'head'; head: GroupHead; size: number }
  | { kind: 'row'; index: number; size: number; level: number }
  | { kind: 'add'; cells?: Record<string, unknown>; size: number; level: number };

const pageData = (results: { data?: RecordPage | null }[]) => results.map((r) => r.data);

// The list's data (split out of ListView): the view's sort / filter / groups, the first page (the total), the lines
// (group headers, header lines, rows, "+ Add record"), TanStack Virtual, the pages under the drawn rows, and the
// column widths with their resize handle (per view, the grid's route).
export function useListLinesPagesAndColumnWidths(tableId: string, viewId: string) {
  const { data: table } = useTable(tableId);
  const { param: sortOnly, ready: sortsReady } = useActiveSorts(table?.fields, viewId);
  const { groups, param: groupParam, ready: groupsReady } = useActiveGroups(table?.fields, viewId);
  const sort = groupParam && sortOnly ? `${groupParam},${sortOnly}` : groupParam || sortOnly;
  const { param: filter, ready: filtersReady } = useActiveFilters(table?.fields, viewId);
  const recordQuery = useMemo(() => ({ sort, filter }), [sort, filter]);
  const queryReady = sortsReady && filtersReady && groupsReady;
  const { visible: fields } = useViewFields(table?.fields, viewId);
  const primary = fields.find((f) => f.isPrimary);
  const scrollRef = useRef<HTMLDivElement>(null);

  const firstPage = useQuery({
    ...recordPageQuery(tableId, 0, recordQuery),
    enabled: queryReady,
    placeholderData: keepPreviousData,
  });
  const total = firstPage.data?.total ?? 0;
  const groupList = useGroupList(tableId, groupParam, filter, queryReady, firstPage.dataUpdatedAt);
  const collapse = useCollapsedGroups(viewId);
  const depth = groups.length;

  // The lines, and each record's line (to scroll to it)
  const { lines, rowLine } = useMemo(() => {
    const out: Line[] = [];
    if (!groupList || !depth) {
      out.push({ kind: 'cols', size: COLS, level: 0 });
      const rows = new Int32Array(total);
      for (let index = 0; index < total; index++) {
        rows[index] = out.length;
        out.push({ kind: 'row', index, size: ROW, level: 0 });
      }
      out.push({ kind: 'add', size: ADD, level: 0 });
      return { lines: out, rowLine: rows };
    }
    const layout = buildGroupLayout(groupList.groups, groups, total, ROW, collapse.state);
    const rows = new Int32Array(total).fill(-1);
    for (const line of layout.lines) {
      if (line.kind === 'head') {
        out.push({ kind: 'head', head: line, size: GROUP_HEAD });
        if (line.level === line.levels - 1 && !line.collapsed) {
          out.push({ kind: 'cols', size: GROUP_COLS, level: depth });
        }
      } else if (line.kind === 'row') {
        rows[line.index] = out.length;
        out.push({ kind: 'row', index: line.index, size: ROW, level: depth });
      } else if (line.kind === 'add') {
        out.push({ kind: 'add', cells: line.cells, size: ADD, level: depth });
      } // gaps: none in a list (measured: the next group header starts right under the last row)
    }
    return { lines: out, rowLine: rows };
  }, [groupList, depth, groups, total, collapse.state]);

  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => lines[i]?.size ?? ROW,
    overscan: OVERSCAN,
    paddingStart: TOP,
    paddingEnd: 96, // ours: room under the last line so the round + never covers it
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, lines]);

  // The pages under the drawn rows, fetched once the scroll has settled (the grid's way, lesson 33)
  const items = virtualizer.getVirtualItems();
  let firstIndex = 0;
  let lastIndex = -1;
  for (const item of items) {
    const line = lines[item.index];
    if (line?.kind !== 'row') continue;
    if (lastIndex < 0) firstIndex = line.index;
    lastIndex = line.index;
  }
  const pagesKey = lastIndex < 0 ? '' : `${Math.floor(firstIndex / PAGE_SIZE)}-${Math.floor(lastIndex / PAGE_SIZE)}`;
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
  const recordAt = useMemo(() => {
    const byPage = new Map(pages.map((page, i) => [page, loaded[i]?.records]));
    return (index: number): RecordRow | undefined => byPage.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
  }, [pages, loaded]);

  // ---- column widths (per view, the grid's route) ----
  const { data: savedWidths } = useColumnWidths(viewId);
  const resizeColumn = useResizeColumn(viewId);
  const [draftWidth, setDraftWidth] = useState<{ fieldId: string; width: number } | null>(null);
  const widthOf = (fieldId: string) =>
    draftWidth?.fieldId === fieldId ? draftWidth.width : (savedWidths?.[fieldId] ?? LIST_WIDTH);
  function startResize(e: React.PointerEvent, fieldId: string) {
    e.preventDefault();
    const startX = e.clientX;
    const start = widthOf(fieldId);
    let width = start;
    const move = (ev: PointerEvent) => {
      width = Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, start + ev.clientX - startX)));
      setDraftWidth({ fieldId, width });
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.body.classList.remove('is-col-resizing');
      if (width !== start) resizeColumn.mutate({ fieldId, width }, { onSettled: () => setDraftWidth(null) });
      else setDraftWidth(null);
    };
    document.body.classList.add('is-col-resizing');
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  return {
    table,
    recordQuery,
    queryReady,
    fields,
    primary,
    scrollRef,
    firstPage,
    total,
    collapse,
    depth,
    lines,
    rowLine,
    virtualizer,
    items,
    recordAt,
    widthOf,
    startResize,
  };
}
