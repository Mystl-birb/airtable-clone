'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useIsMutating, useQueries, useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnSizingState,
  type Row,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  DEFAULT_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  type FieldSummary,
  type RecordPage,
  type RecordRow,
} from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { CellEditor, NUMBER_TYPING, TEXT_EDITABLE, cellText } from './CellEditor';
import { GridCell } from './GridCell';
import { RecordMenu } from './RecordMenu';
import { Skeleton } from './Skeleton';
import { FIELD_ICON } from '@/lib/fieldIcons';
import { ROW_PX, useRowHeight } from '@/lib/rowHeight';
import { useColumnWidths, useResizeColumn } from '@/lib/useColumnWidths';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  PAGE_SIZE,
  generateKey,
  recordPageQuery,
  useAddRecord,
  useDeleteRecords,
  useUpdateCell,
} from '@/lib/useRecords';
import { useTable } from '@/lib/useTable';

const SKELETON_ROWS = [0, 1, 2]; // ours: 3 grey rows while the first page loads (a new base has 3 records)
const ACTIONS_WIDTH = 84; // the left block of each row (grab, number, expand): the frozen part = this + Name
const HEAD_HEIGHT = 32; // the sticky header row: the rows start 32px down inside the scroll box
const OVERSCAN = 10; // ours: rows drawn above and below the visible ones, so a fast scroll doesn't show gaps
const SETTLE_MS = 150; // ours: fetch pages only once the scroll position has stayed still this long
// Kept free under a row scrolled into view from below: the + row (31 + its line) and the 80px under it (ours), so
// after adding a record the + row stays visible above the Add pill
const BOTTOM_ROOM = 32 + 80;
const GHOST_TIP = 'You can also insert a new record anywhere by pressing Shift-Enter'; // airtable.com's tooltip

const column = createColumnHelper<RecordRow>();

// A cell by record id + field id: ids, not row numbers, so it stays the same cell while pages load and rows are added
type CellRef = { recordId: string; fieldId: string };

// useQueries' `combine`: keep only each page's data. Defined once out here (a stable function), so TanStack Query
// hands back the SAME array until a page actually changes, and the useMemo below doesn't redo its work every render.
const pageData = (results: { data?: RecordPage | null }[]) => results.map((r) => r.data);

// The grid (lesson 32) made fast for 100k rows (lesson 33). Three TanStack libraries, each with one job:
// - TanStack Virtual: from the scroll position and the row height it works out WHICH rows are on screen (about 30
//   at a time + OVERSCAN). Only those are in the DOM; two empty spacer divs above and below give the scroll box the
//   height of ALL rows, so the scrollbar looks and drags like a real 100k-row list.
// - TanStack Query: loads the pages (100 rows each) under those rows and keeps them cached. While the scrollbar is
//   being dragged nothing is fetched; once it settles (SETTLE_MS), only the pages under the rows now on screen load,
//   and until then those rows show grey skeleton cells. Dragging to the bottom loads only the last page.
// - TanStack Table: columns and cells, as in lesson 32, for the rows that are drawn.
// Python comparison: like reading a huge file with seek() + read(n) for the part you look at, not read() at once.
// Lesson 34: the + row under the last record and the Add pill's + add an empty record at the end (useAddRecord),
// then the new row is scrolled into view if it isn't already.
// Lesson 35: a click selects a cell (airtable.com calls it the cursor: a blue ring); double-click, Enter or just
// typing opens its editor (CellEditor.tsx), and the change is saved at once (useUpdateCell, optimistic). A selected
// checkbox toggles on a click, Enter or Space.
// Lesson 36: right-click a cell → the record menu (RecordMenu.tsx); Delete record removes the row at once
// (useDeleteRecords) and the selection goes away, as on airtable.com.
// Lesson 37: drag a header's right edge to resize its column (TanStack Table's column resizing). The column and
// every column after it move while dragging; the end of the drag saves the width for this view (useResizeColumn).
// Decorative until their lessons: checkboxes (39), expand buttons (50), the cell's fill handle, column menu ⌄ (44),
// + Add field (40), the pill's "Add…" menu.
export function Grid({ tableId, viewId }: { tableId: string; viewId: string }) {
  const { data: table } = useTable(tableId);
  const rowHeight = ROW_PX[useRowHeight()];
  const scrollRef = useRef<HTMLDivElement>(null);

  // Page 0 is always loaded: it carries `total`, the row count the scrollbar is sized for
  const firstPage = useQuery(recordPageQuery(tableId, 0));
  const total = firstPage.data?.total ?? 0;
  const adding = useIsMutating({ mutationKey: generateKey(tableId) }) > 0;
  const addRecord = useAddRecord(tableId);
  // The row to bring into view after an add. An object, so adding twice to the same index still counts as new.
  const [scrollTarget, setScrollTarget] = useState<{ index: number } | null>(null);
  // The + row's tooltip (fixed, so the scroll box can't cut it off): where it is, or null = hidden
  const [ghostTip, setGhostTip] = useState<{ left: number; top: number } | null>(null);
  const ghostLeftRef = useRef<HTMLSpanElement>(null);
  // The selected cell, and whether it is being edited (only the selected cell can be). startText = what the editor
  // starts with: the cell's text, plus the key pressed when typing started the edit.
  const [cursor, setCursor] = useState<CellRef | null>(null);
  const [editing, setEditing] = useState<{ startText: string } | null>(null);
  const updateCell = useUpdateCell(tableId);
  // The record menu: which record, and where the mouse was (null = closed). menuAnchor = the right-clicked cell.
  const [menu, setMenu] = useState<{ recordId: string; left: number; top: number } | null>(null);
  const menuAnchor = useRef<HTMLElement | null>(null);
  const deleteRecords = useDeleteRecords(tableId);
  // Column widths: the saved ones (per view) with the widths changed on this page on top. `draft` is what
  // TanStack Table changes while a column is dragged; it stays, so the column doesn't jump back while saving.
  const { data: savedWidths } = useColumnWidths(viewId);
  const resizeColumn = useResizeColumn(viewId);
  const [draft, setDraft] = useState<ColumnSizingState>({});
  const columnSizing = useMemo(() => ({ ...savedWidths, ...draft }), [savedWidths, draft]);

  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight, // every row has the same height: no measuring needed
    overscan: OVERSCAN,
    scrollMargin: HEAD_HEIGHT,
    scrollPaddingEnd: BOTTOM_ROOM,
  });
  // A new row height (toolbar) = every row's position changes: drop the old positions
  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rowHeight]);

  // After an add: align 'auto' = scroll only if the row isn't already in view (then it lands at the bottom, with
  // BOTTOM_ROOM under it). Runs after the render that already has the new total, so the virtualizer knows the row.
  useEffect(() => {
    if (scrollTarget) virtualizer.scrollToIndex(scrollTarget.index, { align: 'auto' });
  }, [scrollTarget, virtualizer]);

  function add() {
    setGhostTip(null);
    addRecord.mutate(undefined, { onSuccess: ({ total }) => setScrollTarget({ index: total - 1 }) });
  }

  // airtable.com shows one tooltip per half of the + row: at that half's left edge, 5px under the row
  // (the right half starts where the frozen part ends). Ours: above the row when there's no room below.
  function showGhostTip(half: 'left' | 'right') {
    const r = ghostLeftRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = r.bottom + 5;
    setGhostTip({ left: half === 'left' ? r.left : r.right, top: below + 26 > window.innerHeight ? r.top - 31 : below });
  }

  const items = virtualizer.getVirtualItems(); // the rows to draw now, each with its index and pixel position
  const firstIndex = items.length ? items[0].index : 0;
  const lastIndex = items.length ? items[items.length - 1].index : -1;
  const firstPageNo = Math.floor(firstIndex / PAGE_SIZE);
  const lastPageNo = Math.floor(Math.max(lastIndex, 0) / PAGE_SIZE);

  // The pages under the drawn rows (usually 1, at most 2). All of them are READ from the cache at once, but only
  // fetched when they are still the visible pages SETTLE_MS later (enabled: false still returns cached data).
  const pagesKey = lastIndex < 0 ? '' : `${firstPageNo}-${lastPageNo}`;
  const settledKey = useDebouncedValue(pagesKey, SETTLE_MS);
  const pages = useMemo(() => {
    if (!pagesKey) return [];
    const [from, to] = pagesKey.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }, [pagesKey]);
  const loaded = useQueries({
    queries: pages.map((page) => ({ ...recordPageQuery(tableId, page), enabled: pagesKey === settledKey })),
    combine: pageData,
  });

  // The records of the drawn rows that have loaded. Only these ~50 go to TanStack Table, never all 100k.
  const recordAt = useMemo(() => {
    const byPage = new Map(pages.map((page, i) => [page, loaded[i]?.records]));
    return (index: number): RecordRow | undefined => byPage.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
  }, [pages, loaded]);
  const windowRecords = useMemo(() => {
    const list: RecordRow[] = [];
    for (let i = firstIndex; i <= lastIndex; i++) {
      const record = recordAt(i);
      if (record) list.push(record);
    }
    return list;
  }, [recordAt, firstIndex, lastIndex]);

  // useMemo: a new columns array on every render would make TanStack Table rebuild its columns every time.
  // Each column closes over its field, so the header and the cells know the field's name, type and options.
  const fields = table?.fields;
  const columns = useMemo(
    () =>
      (fields ?? []).map((field) =>
        column.accessor((record) => record.cells[field.id], {
          id: field.id,
          size: DEFAULT_COLUMN_WIDTH, // a column not in the saved widths
          minSize: MIN_COLUMN_WIDTH,
          maxSize: MAX_COLUMN_WIDTH,
          header: () => <GridHeader field={field} />,
          cell: (ctx) => <GridCell field={field} value={ctx.getValue()} />,
        }),
      ),
    [fields],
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
  const rowsById = grid.getRowModel().rowsById;
  const primaryId = fields?.find((f) => f.isPrimary)?.id;
  const fieldsById = useMemo(() => new Map((fields ?? []).map((f) => [f.id, f])), [fields]);

  const toggle = (record: RecordRow, fieldId: string) =>
    updateCell.mutate({ recordId: record.id, fieldId, value: record.cells[fieldId] === true ? null : true });
  const edit = (record: RecordRow, field: FieldSummary, startText: string) => {
    setCursor({ recordId: record.id, fieldId: field.id });
    setEditing({ startText });
  };
  // A click: selects the cell, or toggles a checkbox that was already selected (airtable.com: the first click on a
  // checkbox only selects it)
  function select(record: RecordRow, field: FieldSummary) {
    setMenu(null); // a click on the right-clicked cell itself closes its menu too
    if (cursor?.recordId === record.id && cursor.fieldId === field.id) {
      if (field.type === 'checkbox') toggle(record, field.id);
      return;
    }
    setCursor({ recordId: record.id, fieldId: field.id });
    setEditing(null);
  }

  // Right-click: the cell is selected and the record menu opens at the mouse, instead of the browser's own menu.
  // A right-click inside an open editor keeps the browser's menu (copy / paste).
  function openMenu(record: RecordRow, field: FieldSummary, e: React.MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('.cell-editor')) return;
    e.preventDefault();
    setCursor({ recordId: record.id, fieldId: field.id });
    setEditing(null);
    menuAnchor.current = e.currentTarget;
    setMenu({ recordId: record.id, left: e.clientX, top: e.clientY });
  }

  // Keys pressed on the selected cell (the editor handles its own keys). e.preventDefault stops the key doing its
  // usual thing too: Space scrolling the grid, or the typed letter landing in the editor a second time.
  function onKeyDown(e: React.KeyboardEvent) {
    if (!cursor || editing || (e.target as HTMLElement).getAttribute('role') !== 'gridcell') return;
    const record = rowsById[cursor.recordId]?.original;
    const field = fieldsById.get(cursor.fieldId);
    if (!record || !field) return;
    if (e.key === 'Escape') {
      setCursor(null); // ours: Esc lets go of the cell
      (e.target as HTMLElement).blur();
    } else if (field.type === 'checkbox') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle(record, field.id);
      }
    } else if (TEXT_EDITABLE.has(field.type)) {
      const text = cellText(record.cells[field.id]);
      if (e.key === 'Enter') {
        e.preventDefault();
        edit(record, field, text);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // A printable key: the edit starts with it ADDED to the cell's text, as on airtable.com (measured).
        // A number field ignores keys that can't be part of a number.
        e.preventDefault();
        const typed = text + e.key;
        if (field.type !== 'number' || NUMBER_TYPING.test(typed)) edit(record, field, typed);
      }
    }
  }
  const loading = firstPage.isPending || !table;
  // The + row's right part spans the scrolling columns (all but the frozen primary) + 1 for the last right line,
  // like airtable.com (901 = 5 x 180 + 1)
  const primarySize = primaryId ? grid.getColumn(primaryId)?.getSize() ?? 0 : 0;
  // Where the frozen part ends (its right line, the + row's left part, the summary bar's line): globals.css reads it
  // as var(--frozen-edge). 263 = 84 + 180 - 1 for a Name column of the default width.
  const frozenEdge = ACTIONS_WIDTH + (primaryId ? primarySize : DEFAULT_COLUMN_WIDTH) - 1;
  const columnsWidth = grid.getTotalSize() - primarySize + 1;
  // Spacers: the height of the rows above and below the drawn ones (item.start counts the header's 32px)
  const topSpace = items.length ? items[0].start - HEAD_HEIGHT : 0;
  const bottomSpace = items.length ? virtualizer.getTotalSize() - (items[items.length - 1].end - HEAD_HEIGHT) : 0;
  // The skeleton's cells: the columns' widths, or 3 default ones before the fields have loaded
  const visibleColumns = grid.getVisibleLeafColumns();
  const skeletonWidths = visibleColumns.length
    ? visibleColumns.map((c) => c.getSize())
    : [DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH];

  return (
    <div className="grid-wrap" style={{ '--frozen-edge': `${frozenEdge}px` } as React.CSSProperties}>
      <div
        ref={scrollRef}
        className={resizingId ? 'grid is-resizing' : 'grid'}
        role="grid"
        aria-label="Grid view"
        aria-rowcount={total + 1}
        aria-busy={loading}
        onKeyDown={onKeyDown}
        onScroll={() => {
          setGhostTip(null);
          // ours: a scroll closes (and saves) an open editor, so its row can't scroll away with the edit in it
          if (editing && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        }}
      >
        <div className="grid__inner">
          <div className="grid__head" role="row" aria-rowindex={1}>
            <div className="grid__corner">
              <span className="grid__check" aria-hidden="true" />
            </div>
            {grid.getHeaderGroups()[0].headers.map((header) => (
              <div
                key={header.id}
                role="columnheader"
                className={[
                  'grid__th',
                  header.column.id === primaryId && 'is-primary',
                  header.column.getIsResizing() && 'is-resizing',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ width: header.getSize() }}
              >
                {flexRender(header.column.columnDef.header, header.getContext())}
                {/* the drag handle: 16px wide over the header's right line (8px each side), with a blue line in it
                    on hover and while dragging (CSS). getResizeHandler() starts TanStack's drag on mousedown. */}
                <div className="grid__resize" aria-hidden="true" onMouseDown={header.getResizeHandler()} />
              </div>
            ))}
            <button type="button" className="grid__add-field" aria-label="Add field" title="Add field">
              <AppIcon name="Plus" size={16} />
            </button>
          </div>

          {loading ? (
            SKELETON_ROWS.map((i) => <SkeletonRow key={i} height={rowHeight} widths={skeletonWidths} />)
          ) : (
            <>
              <div style={{ height: topSpace }} />
              {items.map((item) => {
                const record = recordAt(item.index);
                const row = record && rowsById[record.id];
                return row ? (
                  <GridRow
                    key={item.key}
                    row={row}
                    index={item.index}
                    height={rowHeight}
                    primaryId={primaryId}
                    fieldsById={fieldsById}
                    cursorFieldId={cursor?.recordId === row.id ? cursor.fieldId : undefined}
                    editing={cursor?.recordId === row.id ? editing : null}
                    onSelect={select}
                    onEdit={edit}
                    onMenu={openMenu}
                    onSave={(field, value) => updateCell.mutate({ recordId: row.id, fieldId: field.id, value })}
                    onCloseEditor={() => setEditing(null)}
                  />
                ) : (
                  <SkeletonRow key={item.key} index={item.index} height={rowHeight} widths={skeletonWidths} />
                );
              })}
              <div style={{ height: bottomSpace }} />
              <button
                type="button"
                className="grid__ghost"
                aria-label="Insert new record in grid"
                onClick={add}
                onMouseLeave={() => setGhostTip(null)}
              >
                <span ref={ghostLeftRef} className="grid__ghost-left" onMouseEnter={() => showGhostTip('left')}>
                  <span className="grid__ghost-plus">
                    <AppIcon name="Plus" size={16} />
                  </span>
                </span>
                <span
                  className="grid__ghost-right"
                  style={{ width: columnsWidth }}
                  onMouseEnter={() => showGhostTip('right')}
                />
              </button>
            </>
          )}
        </div>
      </div>
      {/* the frozen part's right edge: one line over the whole height, above the cells that scroll under it */}
      <div className="grid__frozen-edge" aria-hidden="true" />
      <div className="grid__summary">
        {/* "100,003 records": the thousands comma is ours (not checked on airtable.com); "Adding…" is ours too */}
        <span className="grid__count" aria-live="polite">
          {adding
            ? 'Adding records…'
            : loading
              ? ''
              : `${total.toLocaleString('en-US')} ${total === 1 ? 'record' : 'records'}`}
        </span>
      </div>
      {ghostTip && (
        <div className="grid__ghost-tip" role="tooltip" style={{ left: ghostTip.left, top: ghostTip.top }}>
          {GHOST_TIP}
        </div>
      )}
      {menu && (
        <RecordMenu
          at={{ left: menu.left, top: menu.top }}
          anchorRef={menuAnchor}
          onClose={() => setMenu(null)}
          onDelete={() => {
            setCursor(null);
            deleteRecords.mutate([menu.recordId]);
          }}
        />
      )}
      <div className="grid__pill">
        <button type="button" className="grid__pill-add" aria-label="Add record" disabled={loading} onClick={add}>
          <AppIcon name="Plus" size={16} />
        </button>
        <button type="button" className="grid__pill-more">
          <AppIcon name="MagicWand" size={16} />
          <span className="grid__pill-label">Add…</span>
        </button>
      </div>
    </div>
  );
}

// One record's row: the left block (grab, number / checkbox on hover, expand) + one cell per column.
// cursorFieldId = the selected cell's column, when the selected cell is in this row (editing: it is being edited).
function GridRow({
  row,
  index,
  height,
  primaryId,
  fieldsById,
  cursorFieldId,
  editing,
  onSelect,
  onEdit,
  onMenu,
  onSave,
  onCloseEditor,
}: {
  row: Row<RecordRow>;
  index: number;
  height: number;
  primaryId: string | undefined;
  fieldsById: Map<string, FieldSummary>;
  cursorFieldId: string | undefined;
  editing: { startText: string } | null;
  onSelect: (record: RecordRow, field: FieldSummary) => void;
  onEdit: (record: RecordRow, field: FieldSummary, startText: string) => void;
  onMenu: (record: RecordRow, field: FieldSummary, e: React.MouseEvent<HTMLElement>) => void;
  onSave: (field: FieldSummary, value: unknown) => void;
  onCloseEditor: () => void;
}) {
  return (
    <div role="row" aria-rowindex={index + 2} className="grid__row" style={{ height }}>
      <div className="grid__actions">
        <span className="grid__grab" aria-hidden="true">
          <AppIcon name="DotsSixVertical" size={12} />
        </span>
        <span className="grid__num">
          <span className="grid__num-text">{index + 1}</span>
          <span className="grid__check" aria-hidden="true" />
        </span>
        <span className="grid__expand-box">
          <button type="button" className="grid__expand" aria-label="Expand row">
            <AppIcon name="ArrowsOutSimple" size={16} />
          </button>
        </span>
      </div>
      {row.getVisibleCells().map((cell) => {
        const field = fieldsById.get(cell.column.id);
        if (!field) return null;
        const isCursor = cell.column.id === cursorFieldId;
        const isEditing = isCursor && editing !== null;
        const className = [
          'grid__td',
          field.id === primaryId && 'is-primary',
          isCursor && 'is-cursor',
          isEditing && 'is-editing',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          // tabIndex: -1 = focusable by a click (so it gets the keys), 0 = the selected cell is also reached by Tab
          <div
            key={cell.id}
            role="gridcell"
            aria-selected={isCursor}
            tabIndex={isCursor ? 0 : -1}
            className={className}
            style={{ width: cell.column.getSize() }}
            onClick={() => onSelect(row.original, field)}
            onContextMenu={(e) => onMenu(row.original, field, e)}
            onDoubleClick={() => {
              if (TEXT_EDITABLE.has(field.type)) onEdit(row.original, field, cellText(cell.getValue()));
            }}
          >
            {isEditing ? (
              <CellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onClose={onCloseEditor}
              />
            ) : (
              flexRender(cell.column.columnDef.cell, cell.getContext())
            )}
            {/* decorative until lesson 50 (expand a long text) and the fill handle's own lesson */}
            {isCursor && field.type === 'multilineText' && (
              <button type="button" className="grid-cell__expand" aria-label="Expand cell" tabIndex={-1}>
                <AppIcon name="ArrowsOutSimple" size={16} />
              </button>
            )}
            {isCursor && !isEditing && <span className="grid-cell__fill" aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}

// A row whose page hasn't loaded yet (or the first load): its number if known, grey bars in the cells
function SkeletonRow({ index, height, widths }: { index?: number; height: number; widths: number[] }) {
  return (
    <div className="grid__row" style={{ height }} aria-hidden="true">
      <div className="grid__actions">
        {index !== undefined && (
          <>
            <span className="grid__grab" />
            <span className="grid__num">
              <span className="grid__num-text">{index + 1}</span>
            </span>
          </>
        )}
      </div>
      {widths.map((width, j) => (
        <div key={j} className={j === 0 ? 'grid__td is-primary' : 'grid__td'} style={{ width }}>
          <Skeleton width="60%" height={12} />
        </div>
      ))}
    </div>
  );
}

// A column header: type icon, name (cut with "…"), the bell on user fields, the ⌄ menu button (shown on hover) and
// the name tooltip (CSS, on hover), all measured on airtable.com.
function GridHeader({ field }: { field: FieldSummary }) {
  return (
    <>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="grid__th-icon" />
      <span className="grid__th-name">
        <span className="grid__th-text">{field.name}</span>
        {field.type === 'singleCollaborator' && (
          <span className="grid__th-bell" aria-hidden="true">
            <AppIcon name="Bell" size={16} />
          </span>
        )}
      </span>
      <button type="button" className="grid__th-menu" aria-label={`Open ${field.name} column menu`}>
        <AppIcon name="ChevronDown" size={16} />
      </button>
      <span className="grid__th-tip" role="tooltip">
        {field.name}
      </span>
    </>
  );
}