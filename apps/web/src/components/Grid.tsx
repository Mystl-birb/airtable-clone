'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useIsMutating, useQueries, useQuery } from '@tanstack/react-query';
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
  GROUP_MAX,
  formatNumber,
  type FieldSummary,
  type RecordPage,
  type Attachment,
  type Collaborator,
  type RecordRow,
} from '@airtable/contract';
import { AddFieldPopup } from './AddFieldPopup';
import { AppIcon } from './AppIcon';
import { CellEditor, TEXT_EDITABLE, cellText, fitsTyping, type EditorExit } from './CellEditor';
import { AttachmentThumbs, FindTextContext, GridCell } from './GridCell';
import { RecordMenu } from './RecordMenu';
import { ExpandedRecord } from './ExpandedRecord';
import { SelectCellEditor } from './SelectCellEditor';
import { MultiSelectCell } from './MultiSelectCellEditor';
import { DateCellEditor } from './DateCellEditor';
import { UserCellEditor } from './UserCellEditor';
import { InviteUserDialog } from './InviteUserDialog';
import { AttachmentDialog } from './AttachmentDialog';
import { FieldMenu } from './FieldMenu';
import { FreezeDivider } from './FreezeDivider';
import { Skeleton } from './Skeleton';
import { useShowToast } from './Snackbar';
import { FIELD_ICON } from '@/lib/fieldIcons';
import { ROW_PX, useRowHeight } from '@/lib/rowHeight';
import { useColumnWidths, useResizeColumn } from '@/lib/useColumnWidths';
import { useFreezeColumns, useShowOrHide, useViewFields } from '@/lib/useViewColumns';
import { useActiveSorts, useApplySorts } from '@/lib/useViewSorts';
import { useActiveFilters } from '@/lib/useViewFilters';
import { useActiveGroups, useApplyGroups, useCollapsedGroups, useGroupList } from '@/lib/useViewGroups';
import { reportFind, useFindState, useSearchRows, type FindMatch } from '@/lib/useFindInView';
import { buildGroupLayout, type GroupHead, type LayoutLine } from '@/lib/groupLayout';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  PAGE_SIZE,
  generateKey,
  recordPageQuery,
  setCell,
  useAddChoice,
  useAddRecord,
  type AddRecordInput,
  useCollaborators,
  useDeleteRecords,
  useDeleteRows,
  useUpdateCell,
  useUploadAttachment,
  type CellChange,
  type RecordQuery,
  type RowRange,
} from '@/lib/useRecords';
import { useDeleteField, useRestoreField, useTable, useUpdateField } from '@/lib/useTable';

const EMPTY_PEOPLE: Collaborator[] = []; // one array while the users load, so the rows' props stay the same
const SKELETON_ROWS = [0, 1, 2]; // ours: 3 grey rows while the first page loads (a new base has 3 records)
const ACTIONS_WIDTH = 84; // the left block of each row (grab, number, expand): the frozen part = this + Name
const HEAD_HEIGHT = 32; // the sticky header row: the rows start 32px down inside the scroll box
const OVERSCAN = 10; // ours: rows drawn above and below the visible ones, so a fast scroll doesn't show gaps
const SETTLE_MS = 150; // ours: fetch pages only once the scroll position has stayed still this long
// Kept free under a row scrolled into view from below: the + row (31 + its line) and the 80px under it (ours), so
// after adding a record the + row stays visible above the Add pill
const BOTTOM_ROOM = 32 + 80;
const GHOST_TIP = 'You can also insert a new record anywhere by pressing Shift-Enter'; // airtable.com's tooltip
const LAST_ROW_HINT = 'To add a new row, press Shift-Enter'; // airtable.com: shown in the cell on ↓ at the last row
// The arrow keys → the direction the selection moves (Python comparison: a dict lookup instead of an if / elif chain)
const ARROWS: Partial<Record<string, 'up' | 'down' | 'left' | 'right'>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

const column = createColumnHelper<RecordRow>();

// The selected cell (lesson 38): the row's place in the table + the column's field id. fieldId null = the row's left
// block (number, checkbox, expand), which ← can reach on airtable.com. A row number, not a record id, because the
// keyboard can jump to rows whose page hasn't loaded yet (Ctrl+↓ in 100k rows): their record id isn't known.
type CellPos = { index: number; fieldId: string | null };

// Lesson 47c "Row filtered" (measured, scratchpad base30 + base31): a row that an edit (or a new row) puts outside
// the view's filter doesn't vanish while it is selected. The view's count already leaves it out and the rows below
// move up, but the row stays drawn half a row above its old place, over its neighbours, with an orange 2px ring
// and an orange "Row filtered" tag under it. ←/→ inside it keep it; selecting another row (↑/↓, a click), Esc, or
// anything else that lets go of the selection hides it (its title says so). Its ⓘ only explains (no click action).
// While it shows, the selected cell's row is POPPED (-1, never a real row number): the drawn rows all compare
// cursor.index with their own index, so none of them thinks it holds the cursor, without a check in each place.
// index = where it was (row numbers of the rows below it now start there), query = the view it belongs to.
const POPPED = -1;
type Popped = { record: RecordRow; index: number; query: RecordQuery };
const POPPED_TITLE =
  "This row is no longer visible based on this view's filters, and will be hidden when you select another row";

// The ticked rows (lesson 39). "Select all" in 100k rows must not build a set of 100k numbers, so it is stored the
// other way round: all = every row is ticked EXCEPT the ones in rows; otherwise only the ones in rows are ticked.
// Python comparison: a set, plus a flag that flips its meaning (like "everything but these").
type Checked = { all: boolean; rows: ReadonlySet<number> };
const NONE_CHECKED: Checked = { all: false, rows: new Set() };

// Sorted row numbers → ranges of neighbours: [1,2,3,7] → [{1-3},{7-7}] (what the delete route takes)
function toRanges(sorted: number[]): RowRange[] {
  const out: RowRange[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && last.to === i - 1) last.to = i;
    else out.push({ from: i, to: i });
  }
  return out;
}

// The cells a key or a double-click opens an editor in: text-like ones (CellEditor), single selects (lesson 42) and
// dates (lesson 43). The last two open by a click on the already selected cell too (POPUP_EDITORS, measured).
// Lesson 44b: User cells open their user list (UserCellEditor) the same ways.
// Multiple selects too (their list hangs under the selected cell, MultiSelectCell).
const POPUP_EDITORS = new Set<FieldSummary['type']>(['singleSelect', 'date', 'singleCollaborator', 'multipleSelects']);
const opensEditor = (field: FieldSummary) => TEXT_EDITABLE.has(field.type) || POPUP_EDITORS.has(field.type);

// An open editor's own parts: a press or right-click there is the editor's, not the cell's. The select list (lesson
// 42) and the date's calendar and time list (lesson 43) are drawn in .app (a portal), but React still bubbles their
// events to the cell
// events to the cell. Lesson 44b: the user list, and an attachment cell's 📎 button (it opens the upload window).
const EDITOR_PARTS =
  '.cell-editor, .select-editor, .choice-popover, .date-editor, .date-picker, .time-list, .user-popover, .grid-cell__attach, ' +
  '.multi-editor';

// useQueries' `combine`: keep only each page's data. Defined once out here (a stable function), so TanStack Query
// hands back the SAME array until a page actually changes, and the useMemo below doesn't redo its work every render.
const pageData = (results: { data?: RecordPage | null }[]) => results.map((r) => r.data);


export function Grid({ tableId, viewId }: { tableId: string; viewId: string }) {
  const { data: table } = useTable(tableId);
  // Lesson 46: the view's sorts ('' = none) go into every page request and its cache key; sortedIds = the columns
  // to tint. Pages load only once the sorts are known (sortsReady), so an unsorted list never flashes first.
  const { param: sortOnly, sortedIds, ready: sortsReady } = useActiveSorts(table?.fields, viewId);
  // Lesson 48: the view's group levels. Grouping = sorting by the group fields FIRST (the rows of a group come
  // together), so the records API simply gets them in front of the sorts: one order for the pages, deleting rows,
  // a new row's place and the "Row filtered" row. groupedIds = the columns to tint.
  const { groups, param: groupParam, groupedIds, ready: groupsReady } = useActiveGroups(table?.fields, viewId);
  const sort = groupParam && sortOnly ? `${groupParam},${sortOnly}` : groupParam || sortOnly;
  // Lesson 47a: the view's filter, the same way; recordQuery = both, for every page request and its cache key
  const { param: filter, filteredIds, ready: filtersReady } = useActiveFilters(table?.fields, viewId);
  const recordQuery = useMemo(() => ({ sort, filter }), [sort, filter]);
  const queryReady = sortsReady && filtersReady && groupsReady;
  const applySorts = useApplySorts(viewId); // the column menu's Sort items
  const applyGroups = useApplyGroups(viewId); // lesson 48: its "Group by this field"
  const rowHeightName = useRowHeight();
  const rowHeight = ROW_PX[rowHeightName];
  const scrollRef = useRef<HTMLDivElement>(null);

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
  const adding = useIsMutating({ mutationKey: generateKey(tableId) }) > 0;
  const addRecord = useAddRecord(tableId, recordQuery);
  // The row to bring into view after an add. An object, so adding twice to the same index still counts as new.
  const [scrollTarget, setScrollTarget] = useState<{ index: number } | null>(null);
  // The + row's tooltip (fixed, so the scroll box can't cut it off): where it is, or null = hidden
  const [ghostTip, setGhostTip] = useState<{ left: number; top: number } | null>(null);
  const ghostLeftRef = useRef<HTMLSpanElement>(null);
  // The selected cell, and whether it is being edited (only the selected cell can be). startText = what the editor
  // starts with: the cell's text, plus the key pressed when typing started the edit.
  const [cursor, setCursor] = useState<CellPos | null>(null);
  const [editing, setEditing] = useState<{ startText: string } | null>(null);
  // ↓ on the last row: the hint in the cell (cleared by any move)
  const [lastRowHint, setLastRowHint] = useState(false);
  // Lesson 47c: the "Row filtered" row (null = none). It belongs to the view's filter of the moment: once the filter
  // or sort changes it goes, with the selection on it. Set while rendering (React allows a component to change its
  // own state there: it renders again at once, before anything is drawn), so no effect and no flash.
  const [popped, setPopped] = useState<Popped | null>(null);
  if (popped && popped.query !== recordQuery) {
    setPopped(null);
    if (cursor?.index === POPPED) setCursor(null);
  }
  // When the grid last scrolled to the selection by itself: such a scroll must not close a just-opened editor
  const autoScrolledAt = useRef(0);
  const updateCell = useUpdateCell(tableId, recordQuery);
  const addChoice = useAddChoice(tableId); // lesson 42: "Add option" in a select cell
  // Lesson 44b: the people for User cells; the invite window and the attachment window (which cell opened them)
  const people = useCollaborators(tableId).data ?? EMPTY_PEOPLE;
  const [invite, setInvite] = useState(false);
  const [attachTo, setAttachTo] = useState<{ recordId: string; fieldId: string } | null>(null);
  const uploadAttachment = useUploadAttachment(tableId);
  // The record menu: which record, and where the mouse was (null = closed). menuAnchor = the right-clicked cell.
  // selection: set when it was opened inside a selection of several records (their count and row ranges)
  const [menu, setMenu] = useState<{
    recordId: string;
    index: number; // lesson 50: the row and its record, for "Expand record"
    record: RecordRow;
    left: number;
    top: number;
    selection: { count: number; ranges: RowRange[] } | null;
  } | null>(null);
  const menuAnchor = useRef<HTMLElement | null>(null);
  const deleteRecords = useDeleteRecords(tableId);
  const deleteRows = useDeleteRows(tableId, recordQuery);
  // Lesson 50: the expanded record window (null = closed): the row's place in the view, and its record when it was
  // opened from a drawn row (then it shows at once; the arrows open rows by place, with skeletons until loaded)
  const [expanded, setExpanded] = useState<{ index: number; record?: RecordRow } | null>(null);
  
  const [rangeEnd, setRangeEnd] = useState<CellPos | null>(null);
  const [checked, setChecked] = useState<Checked>(NONE_CHECKED);
  const checkAnchor = useRef<number | null>(null);
  const dragging = useRef(false);
  const onSameClick = useRef<'toggle' | 'edit' | null>(null);
  // Lesson 40: the Add-field popup, open or not, and the + button it hangs from
  const [addingField, setAddingField] = useState(false);
  const addFieldRef = useRef<HTMLButtonElement>(null);
    // Lesson 44: the open field menu and the field being edited (null = none), and the header cell they hang under
  const [fieldMenu, setFieldMenu] = useState<FieldSummary | null>(null);
  const [editingField, setEditingField] = useState<FieldSummary | null>(null);
  const fieldAnchor = useRef<HTMLElement | null>(null);
  const updateField = useUpdateField(tableId);
  const deleteField = useDeleteField(tableId);
  const restoreField = useRestoreField(tableId);
  const showToast = useShowToast();
  // Column widths: the saved ones (per view) with the widths changed on this page on top. `draft` is what
  // TanStack Table changes while a column is dragged; it stays, so the column doesn't jump back while saving.
  const { data: savedWidths } = useColumnWidths(viewId);
  const resizeColumn = useResizeColumn(viewId);
  const [draft, setDraft] = useState<ColumnSizingState>({});
  const columnSizing = useMemo(() => ({ ...savedWidths, ...draft }), [savedWidths, draft]);

  const virtualizer = useVirtualizer({
    count: layout ? layout.lines.length : total,
    getScrollElement: () => scrollRef.current,
    // every row has the same height: no measuring needed. Lesson 48: grouped, each line has its own (headers 48,
    // "+" rows 31, gaps 9), known in advance too.
    estimateSize: (i) => (layout ? (layout.lines[i]?.size ?? rowHeight) : rowHeight),
    overscan: OVERSCAN,
    scrollMargin: HEAD_HEIGHT,
    scrollPaddingStart: HEAD_HEIGHT, // a row scrolled into view from above stops under the sticky header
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
  }, [scrollTarget, virtualizer]);

  // The + row / the pill's + (lessons 34 + 47c): the new row, its primary cell selected with the editor open, as on
  // airtable.com (measured in base13 and base31; until 47c ours only scrolled to it). Selected, a new row that the
  // view's filter hides can show as a "Row filtered" row: without the selection it would never be seen.
  function add() {
    setGhostTip(null);
    addRow(primaryId ?? null);
  }

  // Lesson 47c: the API says where the new row is in this view (index), or null = hidden by the filter. Hidden, it
  // becomes the "Row filtered" row at the end (index = total: under the last row). Shared by add() and Shift+Enter.
  // query: the view when the click happened. If the filter changed before the answer came, nothing is selected.
  // Lesson 48: cells = a group's values (its "+" row): the new row starts in that group
  // Record menu: near = Insert record above / below, Duplicate record. Ours (not captured): the new row is selected
  // on its primary cell; a blank inserted row opens its editor like the + row, a copy doesn't.
  // after = told the new row's place once it is selected (null = the filter hides it): the record window uses it
  function addRow(
    fieldId: string | null,
    cells?: Record<string, unknown>,
    near?: AddRecordInput['near'],
    after?: (index: number | null) => void,
  ) {
    const query = recordQuery;
    addRecord.mutate({ cells, near }, {
      onSuccess: ({ record, total, index }) => {
        if (live.current.query !== query) return;
        const field = fieldId ? fieldsById.get(fieldId) : undefined;
        if (index === null) {
          setPopped({ record, index: total, query });
          moveTo({ index: POPPED, fieldId });
          setScrollTarget({ index: Math.max(total - 1, 0) }); // the last row in view: the new one is just under
        } else {
          moveTo({ index, fieldId });
          setScrollTarget({ index });
        }
        if (field && opensEditor(field) && !near?.duplicate) setEditing({ startText: '' });
        after?.(index);
      },
    });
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
  // Lesson 45: only the view's shown fields, in the view's order (useViewFields), become columns. Everything below
  // (keyboard order, fieldsById, the frozen primary) works on these, so a hidden field is simply not there.
  const { visible: fields, frozenCount: savedFrozen } = useViewFields(table?.fields, viewId);
  const freezeColumns = useFreezeColumns(viewId); // lesson 46c: the divider's drop
  const showOrHide = useShowOrHide(viewId); // the column menu's "Hide field"
  // Lesson 49: Find in view. The find bar keeps its text in the find store; the API says which rows match (in this
  // view's order: the same sort + filter as the pages). Every match in order: matching field NAMES first (airtable.com
  // counts the header first), then each row's matching cells in column order. Hidden fields don't count.
  // reportFind tells the bar how many there are ("N of M"); the bar moves `current`.
  const find = useFindState(viewId);
  const search = useSearchRows(tableId, find.query, recordQuery, queryReady, firstPage.dataUpdatedAt);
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
  const findTruncated = !!search.data?.truncated;
  useEffect(() => {
    reportFind(viewId, findMatches.length, search.loading, findTruncated);
  }, [viewId, findMatches.length, search.loading, findTruncated]);
  const columns = useMemo(
    () =>
      (fields ?? []).map((field) =>
        // lesson 44b: a created time column shows the record's own createdAt (nothing is stored in its cells)
        column.accessor((record) => (field.type === 'createdTime' ? record.createdAt : record.cells[field.id]), {
          id: field.id,
          size: DEFAULT_COLUMN_WIDTH, // a column not in the saved widths
          minSize: MIN_COLUMN_WIDTH,
          maxSize: MAX_COLUMN_WIDTH,
          header: () => <GridHeader field={field} />,
          cell: (ctx) => <GridCell tableId={tableId} field={field} value={ctx.getValue()} />,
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
  const rowsById = grid.getRowModel().rowsById;
  const primaryId = fields?.find((f) => f.isPrimary)?.id;
  const fieldsById = useMemo(() => new Map((fields ?? []).map((f) => [f.id, f])), [fields]);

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
    frozenX += grid.getColumn(f.id)?.getSize() ?? DEFAULT_COLUMN_WIDTH;
    freezeEdges.push(frozenX - 1); // - 1: the last frozen column covers the next one's first px (margin-right -1)
  }
  const lastFrozenId = fields[frozenCount - 1]?.id;
  const frozenWidth = frozenLeft.size ? freezeEdges[frozenCount - 1] + 1 - ACTIONS_WIDTH : 0;

  // The columns in keyboard order: the left block (null), then the fields
  const navColumns = useMemo(() => [null, ...(fields ?? []).map((f) => f.id)], [fields]);
  const lastRow = total - 1;

  // Every way of selecting a cell goes through here: the editor closes, the last-row hint and the range go away
  // Lesson 47c: anywhere but the "Row filtered" row itself = that row goes (airtable.com: "will be hidden when you
  // select another row"; Esc, which lets go of the selection, hides it too: measured)
  function moveTo(pos: CellPos | null) {
    if (pos?.index !== POPPED) setPopped(null);
    setCursor(pos);
    setRangeEnd(null);
    setEditing(null);
    setLastRowHint(false);
  }
  // One step from the selected cell, stopping at the edges (airtable.com doesn't wrap: Tab on the last column stays)
  // Lesson 48: ↑/↓ skip the rows of collapsed groups (ours); none left that way = it stays
  function step(pos: CellPos, dir: 'up' | 'down' | 'left' | 'right', toEdge = false): CellPos {
    const next = rawStep(pos, dir, toEdge);
    if (!layout || (dir !== 'up' && dir !== 'down') || next.index < 0 || toLine(next.index) >= 0) return next;
    // toEdge (Ctrl+↑/↓) went to the very first / last row: search back inwards from there
    const delta = (dir === 'down') === !toEdge ? 1 : -1;
    for (let i = next.index; i >= 0 && i <= lastRow; i += delta) if (toLine(i) >= 0) return { ...next, index: i };
    return pos;
  }
  function rawStep(pos: CellPos, dir: 'up' | 'down' | 'left' | 'right', toEdge = false): CellPos {
    const col = navColumns.indexOf(pos.fieldId);
    const lastCol = navColumns.length - 1;
    // Lesson 47c: from the "Row filtered" row, ↑ = the row drawn above it (at - 1) and ↓ = the one under it, which
    // now has the row number it had (at). Nothing left in the view: it stays.
    if (pos.index === POPPED && (dir === 'up' || dir === 'down')) {
      const at = popped?.index ?? 0;
      if (lastRow < 0) return pos;
      if (dir === 'up') return { ...pos, index: toEdge ? 0 : Math.min(Math.max(at - 1, 0), lastRow) };
      return { ...pos, index: toEdge ? lastRow : Math.min(at, lastRow) };
    }
    if (dir === 'up') return { ...pos, index: toEdge ? 0 : Math.max(pos.index - 1, 0) };
    if (dir === 'down') return { ...pos, index: toEdge ? lastRow : Math.min(pos.index + 1, lastRow) };
    const next = dir === 'left' ? (toEdge ? 0 : Math.max(col - 1, 0)) : toEdge ? lastCol : Math.min(col + 1, lastCol);
    return { ...pos, fieldId: navColumns[next] };
  }

  // Lesson 39: the range of cells as row and column numbers (columns in navColumns' order, so the left block is 0).
  // Only between real cells: a range never starts at or reaches the left block.
  const colOf = (pos: CellPos) => navColumns.indexOf(pos.fieldId);
  const range =
    cursor && rangeEnd
      ? {
          top: Math.min(cursor.index, rangeEnd.index),
          bottom: Math.max(cursor.index, rangeEnd.index),
          left: Math.min(colOf(cursor), colOf(rangeEnd)),
          right: Math.max(colOf(cursor), colOf(rangeEnd)),
        }
      : null;
  const rangeFieldIds = range ? new Set(navColumns.slice(range.left, range.right + 1) as string[]) : null;
  const inRange = (index: number, fieldId: string) =>
    !!range && index >= range.top && index <= range.bottom && !!rangeFieldIds?.has(fieldId);
  // The fill handle: at the range's bottom-right cell (measured), or on the selected cell
  const fill = range ? { index: range.bottom, fieldId: navColumns[range.right] } : cursor;

  // Ticked rows: is row i ticked, and how many are
  const isChecked = (index: number) => checked.all !== checked.rows.has(index);
  const checkedCount = checked.all ? total - checked.rows.size : checked.rows.size;
  const allChecked = total > 0 && checkedCount === total;

  // Grow (or shrink) the range to pos. Back on the selected cell itself = no range.
  function extendTo(pos: CellPos) {
    setRangeEnd(cursor && pos.index === cursor.index && pos.fieldId === cursor.fieldId ? null : pos);
    setChecked(NONE_CHECKED);
    setEditing(null);
    setLastRowHint(false);
  }

  // An open editor saves when it loses the focus (blur). A mousedown that changes the selection runs BEFORE the
  // browser moves the focus, and could remove the editor first: then it would never blur, and the edit would be lost.
  // So it is blurred (and saved) by hand first.
  function blurEditor() {
    const active = document.activeElement;
    if (editing && active instanceof HTMLElement && active.closest('.cell-editor, .date-editor')) active.blur();
  }

  // A row checkbox clicked: ticks or unticks the row; with Shift, ticks every row from the last clicked one to this
  // one (measured: Shift+click from row 2 to row 5 ticked 2-5). The selected cell goes away (measured).
  // The new set is a copy (new Set(...)): React state is never changed in place, or React wouldn't see the change.
  function checkRow(index: number, shift: boolean) {
    setMenu(null);
    moveTo(null);
    const rows = new Set(checked.rows);
    // tick (or untick) row i, whichever way the "all" flag points: ticked = (all XOR in rows)
    const set = (i: number, on: boolean) => (on !== checked.all ? rows.add(i) : rows.delete(i));
    const anchor = checkAnchor.current;
    if (shift && anchor !== null && anchor < total) {
      for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) set(i, true);
    } else {
      set(index, !isChecked(index));
    }
    checkAnchor.current = index;
    setChecked({ all: checked.all, rows });
  }
  // The header checkbox: all ticked → none (measured); otherwise → all (ours when only some are ticked)
  function checkAll() {
    setMenu(null);
    moveTo(null);
    checkAnchor.current = null;
    setChecked(allChecked ? NONE_CHECKED : { all: true, rows: new Set() });
  }
  // The ticked rows as ranges for the delete route. "All except some" = the gaps between the exceptions.
  function checkedRanges(): RowRange[] {
    const sorted = [...checked.rows].sort((a, b) => a - b);
    if (!checked.all) return toRanges(sorted);
    const out: RowRange[] = [];
    let from = 0;
    for (const i of sorted) {
      if (i > from) out.push({ from, to: i - 1 });
      from = i + 1;
    }
    if (from <= lastRow) out.push({ from, to: lastRow });
    return out;
  }

  // The mouse button is let go anywhere (even outside the grid): the drag is over
  useEffect(() => {
    const up = () => {
      dragging.current = false;
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  // After the selection moves: bring it into view. Rows: the virtualizer ('auto' = only if it's not already
  // visible). Columns: by hand, because the frozen Name column covers the left part of the scroll box: a column
  // must end up right of it, or inside the right edge. column.getStart() = the column's x among the columns.
  // Lesson 39: with a range, its moving corner is the part to keep in view (Shift+arrows). Not during a mouse drag
  // (ours): scrolling would slide other cells under the mouse, grow the range again and keep scrolling.
  
    // Lesson 38: bring a row and a column into view (the selection; lesson 49 also the current find match).
  // index null = a column only (a field NAME match: the header is always on screen).
  function scrollIntoView(index: number | null, fieldId: string | null) {
    autoScrolledAt.current = Date.now();
    // lesson 47c: the "Row filtered" row is already where the user is looking (it has no row of its own to scroll to)
    if (index !== null && index !== POPPED && toLine(index) >= 0) {
      virtualizer.scrollToIndex(toLine(index), { align: 'auto' });
    }
    const el = scrollRef.current;
    const column = fieldId && !frozenLeft.has(fieldId) ? grid.getColumn(fieldId) : undefined;
    if (!el || !column) return;
    const frozen = ACTIONS_WIDTH + frozenWidth; // lesson 46c: every frozen column covers the left part
    const left = ACTIONS_WIDTH + column.getStart();
    const right = left + column.getSize();
    if (left < el.scrollLeft + frozen) el.scrollLeft = left - frozen;
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
  }
  const seen = rangeEnd ?? cursor;
  useEffect(() => {
    if (!seen || (rangeEnd && dragging.current)) return; // a plain click still scrolls its cell into view
    scrollIntoView(seen.index, seen.fieldId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the selection moves, not on every render
  }, [seen?.index, seen?.fieldId]);
  // Lesson 49: a new current match (typing, Enter, the arrows) scrolls into view; the selection and the focus stay
  useEffect(() => {
    if (currentMatch) scrollIntoView(currentMatch.index, currentMatch.fieldId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the current match changes
  }, [currentMatch?.index, currentMatch?.fieldId]);

  // The keyboard focus follows the selection: on the selected cell once it is drawn, or on the grid itself while
  // its row is still loading (the keys keep working either way). Never taken from a menu, the toolbar or an input
  // outside the grid, and never while editing (the editor has it).
  useEffect(() => {
    const box = scrollRef.current;
    if (!cursor || editing || !box) return;
    const active = document.activeElement;
    if (active && active !== document.body && !box.contains(active)) return;
    const cell = box.querySelector<HTMLElement>('[data-cursor]');
    if (cell && active !== cell) cell.focus({ preventScroll: true });
    else if (!cell && active !== box) box.focus({ preventScroll: true });
  });

  // Lesson 47c: the state as of the last render, for answers that arrive later (a save's answer can't use the
  // values its function closed over: the selection may have moved since). Updated after every render.
  const live = useRef({ cursor, popped, recordAt, query: recordQuery });
  useLayoutEffect(() => {
    live.current = { cursor, popped, recordAt, query: recordQuery };
  });

  // Lesson 47c fix (user): a press ANYWHERE but the "Row filtered" row hides it, not only another row (the empty
  // grid under the rows, the header, the toolbar, outside the grid). Its own editor parts (portals) and menus
  // opened from it (right-click) don't count. The selection goes with it: its row is gone.
  const hidePopped = useRef(() => {});
  hidePopped.current = () => {
    blurEditor(); // its open editor saves first (on blur), or moveTo would remove it unsaved
    moveTo(null);
  };
  useEffect(() => {
    if (!popped) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(`.grid__popped, [role="menu"], ${EDITOR_PARTS}`)) return;
      if (target.closest('.grid__row')) return; // another row: its own mousedown already moves the selection there
      if (live.current.cursor?.index === POPPED) hidePopped.current();
      else setPopped(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [popped]);

  // Rows slide to their new place instead of jumping (user, 2026-12-30; ours, airtable.com's motion not measured):
  // a filter, sort, delete, a new row, the "Row filtered" row leaving the list. The FLIP trick: after each render,
  // compare every drawn row's top with where it was last time (by record id); a row that moved is drawn back at its
  // old place with a transform and animated to its new one. Only rows that are drawn both times can slide; a row
  // seen within the last second counts too, and while only skeletons are drawn (a new sort / filter loading) the last
  // places are kept. A row height
  // change moves everything: no slide then. Python comparison: a dict {record_id: (top, seen_at)} kept between frames.
  // The "Row filtered" row slides up from its own place to where it floats, half a row higher (user: airtable.com's
  // slides upward; ours jumped there). Runs once each time a row pops (its record id changes), not on its edits.
  const poppedId = popped?.record.id;
  const poppedIndex = popped?.index ?? 0;
  useLayoutEffect(() => {
    const el = poppedId ? scrollRef.current?.querySelector<HTMLElement>('.grid__popped') : null;
    if (!el) return;
    const top = rowTop(poppedIndex);
    const from = top - Math.max(top - rowHeight / 2, HEAD_HEIGHT);
    if (from > 0) {
      el.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], {
        duration: 200,
        easing: 'ease-out',
      });
    }
  }, [poppedId]);

  const rowTops = useRef(new Map<string, { top: number; at: number }>());
  const lastRowHeight = useRef(rowHeight);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const now = performance.now();
    const prev = rowTops.current;
    const next = new Map<string, { top: number; at: number }>();
    const slide = lastRowHeight.current === rowHeight;
    lastRowHeight.current = rowHeight;
    for (const el of box.querySelectorAll<HTMLElement>('[data-record-id]')) {
      const id = el.dataset.recordId!;
      const top = el.offsetTop; // its place in the layout (a transform doesn't change it)
      next.set(id, { top, at: now });
      const was = prev.get(id);
      if (!slide || !was || was.top === top) continue;
      // still sliding from the last change: start from where it is drawn now, not from its old place
      const running = el.getAnimations();
      const shown = getComputedStyle(el).transform;
      const offset = running.length && shown !== 'none' ? new DOMMatrixReadOnly(shown).m42 : 0;
      running.forEach((a) => a.cancel());
      const from = was.top - top + offset;
      if (Math.abs(from) > box.clientHeight) continue; // from far away: it just appears
      el.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], {
        duration: 200,
        easing: 'ease-out',
      });
    }
    // No row drawn at all (skeletons while a new sort / filter loads, which can take over a second): keep the last
    // places as they are, so the rows slide from there when they come back
    if (next.size === 0) return;
    for (const [id, was] of prev) if (!next.has(id) && now - was.at < 1000) next.set(id, was);
    rowTops.current = next;
  });

  // Every cell save goes through here (typing, ticking, Backspace, the popup editors). Lesson 47c, in a filtered
  // view the answer says whether the row still matches:
  // - no longer, and the selection is still on that row → it becomes the "Row filtered" row, in the same place;
  // - the "Row filtered" row matches again → it goes back into the list at its row number (asked with locate);
  // - the "Row filtered" row is edited and still doesn't match → its copy gets the saved record.
  // Its copy is changed at once too (the cached pages, which useUpdateCell changes, no longer hold it).
  function saveCell(change: CellChange) {
    const query = recordQuery;
    const p = popped?.record.id === change.recordId ? popped : null;
    const before = p ? (p.record.cells[change.fieldId] ?? null) : null;
    const patchPopped = (fn: (record: RecordRow) => RecordRow) =>
      setPopped((cur) => (cur && cur.record.id === change.recordId ? { ...cur, record: fn(cur.record) } : cur));
    if (p) patchPopped((r) => setCell(r, change.fieldId, change.value));
    updateCell.mutateAsync({ ...change, locate: !!p }).then(
      ({ record, visible, index }) => {
        const now = live.current;
        if (!query.filter || now.query !== query || !now.cursor) return;
        const cur = now.cursor;
        if (cur.index === POPPED && now.popped?.record.id === record.id) {
          if (visible && index !== null) {
            setPopped(null);
            setCursor({ index, fieldId: cur.fieldId });
          } else if (!visible) {
            patchPopped(() => record);
          }
        } else if (!visible && cur.index !== POPPED && now.recordAt(cur.index)?.id === record.id) {
          setPopped({ record, index: cur.index, query });
          setCursor({ index: POPPED, fieldId: cur.fieldId });
          setRangeEnd(null);
        }
      },
      // not saved: the copy goes back too (useUpdateCell puts the cached pages back itself)
      () => {
        if (p) patchPopped((r) => setCell(r, change.fieldId, before));
      },
    );
  }

  const toggle = (record: RecordRow, fieldId: string) =>
    saveCell({ recordId: record.id, fieldId, value: record.cells[fieldId] === true ? null : true });
  const edit = (index: number, field: FieldSummary, startText: string) => {
    moveTo({ index, fieldId: field.id });
    setEditing({ startText });
  };
  // The mouse button goes down on a cell (lesson 39 moved this from the click to the mousedown, so a drag can start
  // here): selects the cell and starts a drag. Shift = the range grows to this cell instead. Clicking a cell clears
  // the ticked rows (measured). A checkbox cell that was already selected is ticked by the click that follows
  // (airtable.com: the first click on a checkbox only selects it); a select cell opens its list (measured, lesson 42).
  // Only the left button; never inside the editor.
  function pressCell(index: number, field: FieldSummary, e: React.MouseEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(EDITOR_PARTS)) return;
    blurEditor();
    setMenu(null); // a click on the right-clicked cell itself closes its menu too
    const pos = { index, fieldId: field.id };
    if (e.shiftKey && cursor?.fieldId && cursor.index !== POPPED && index !== POPPED) {
      e.preventDefault(); // no text selected by the Shift+click
      extendTo(pos);
      return;
    }
    setChecked(NONE_CHECKED);
    const same = cursor?.index === index && cursor.fieldId === field.id;
    const once = same && !rangeEnd;
    onSameClick.current =
      once && field.type === 'checkbox' ? 'toggle' : once && POPUP_EDITORS.has(field.type) ? 'edit' : null;
    dragging.current = true;
    if (same) {
      setRangeEnd(null);
      setLastRowHint(false);
    } else {
      moveTo(pos);
    }
  }
  // The mouse moves onto a cell with the button still down (buttons === 1: only the left one): the range grows to it
  function dragOver(index: number, field: FieldSummary, e: React.MouseEvent) {
    if (!dragging.current) return;
    if (e.buttons !== 1) dragging.current = false; // the button was let go outside the window
    else if (cursor?.fieldId && cursor.index !== POPPED && index !== POPPED) extendTo({ index, fieldId: field.id });
  }
  function clickCell(record: RecordRow, field: FieldSummary) {
    const action = onSameClick.current;
    onSameClick.current = null;
    if (action === 'toggle') toggle(record, field.id);
    if (action === 'edit' && cursor) edit(cursor.index, field, '');
  }

    // Lesson 44: a header's menu, under that header cell. toggle: the ⌄ closes the menu it opened (a right-click
  // always opens). usePopup ignores presses on the anchor (the header), so this click decides alone.
  function openFieldMenu(field: FieldSummary, th: HTMLElement, toggle: boolean) {
    fieldAnchor.current = th;
    setFieldMenu((open) => (toggle && open?.id === field.id ? null : field));
  }

  // Delete field: the column goes at once (optimistic). The toast's undo (or Ctrl-Z) makes it again in the same
  // place: `index` comes from useDeleteField's onMutate (TanStack hands its result to onSuccess, 3rd argument).
  function removeField(field: FieldSummary) {
    moveTo(null); // the selected cell may be in that column
    deleteField.mutate(field.id, {
      onSuccess: (deleted, _fieldId, context) =>
        showToast({
          message: 'Field moved to trash',
          hint: 'Press Ctrl-Z to undo.',
          actionLabel: 'undo',
          onAction: () => restoreField.mutate({ deleted, index: context?.index ?? -1 }),
        }),
    });
  }
  // Edit field → Save went through: "Field updated", whose undo saves the settings the field had before (ours: a
  // changed type converts back, so cells the first conversion emptied stay empty; airtable.com restores them)
  function fieldSaved(before: FieldSummary) {
    showToast({
      message: 'Field updated',
      hint: 'Press Ctrl-Z to undo.',
      actionLabel: 'undo',
      onAction: () =>
        updateField.mutate({ fieldId: before.id, name: before.name, type: before.type, options: before.options }),
    });
  }
  
  function openMenu(index: number, record: RecordRow, field: FieldSummary, e: React.MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest(EDITOR_PARTS)) return;
    e.preventDefault();
    menuAnchor.current = e.currentTarget;
    const at = { recordId: record.id, index, record, left: e.clientX, top: e.clientY };
    if (range && inRange(index, field.id)) {
      const count = range.bottom - range.top + 1;
      setMenu({ ...at, selection: count > 1 ? { count, ranges: [{ from: range.top, to: range.bottom }] } : null });
      return;
    }
    if (checkedCount > 1 && isChecked(index)) {
      moveTo(null);
      setMenu({ ...at, selection: { count: checkedCount, ranges: checkedRanges() } });
      return;
    }
    setChecked(NONE_CHECKED); // ours: like a click on a cell
    moveTo({ index, fieldId: field.id });
    setMenu({ ...at, selection: null });
  }

  // Lesson 50: open row `index` in the expanded record. An open cell editor saves first; the "Row filtered" row
  // (index POPPED) opens at the place it had.
  function expand(index: number, record?: RecordRow) {
    blurEditor();
    setMenu(null);
    setExpanded({ index: index === POPPED ? (popped?.index ?? 0) : index, record });
  }

  // The editor was closed by Enter / Tab: the selection moves on from the cell that was edited
  function closeEditor(exit: EditorExit) {
    setEditing(null);
    if (cursor && exit) moveTo(step(cursor, exit));
  }

  // Shift+Enter on the last row: a new empty row at the end, selected in the same column, its editor open
  // (airtable.com inserts below ANY row; inserting in the middle comes with "Insert record below", ours)
  function addBelow(pos: CellPos) {
    addRow(pos.fieldId);
  }

  // Keys pressed on the selected cell or the grid (the editor handles its own keys). Keys typed into anything else
  // inside the grid (a header's menu button…) are left alone. e.preventDefault stops the key doing its usual thing
  // too: arrows / Space scrolling the grid, Tab leaving it, or the typed letter landing in the editor a second time.
  function onKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (!cursor || editing || (target !== scrollRef.current && !target.hasAttribute('data-cell'))) return;
    const toEdge = e.ctrlKey || e.metaKey; // Ctrl+arrow: to the first / last row or column
    const dir = e.key === 'Tab' ? (e.shiftKey ? 'left' : 'right') : ARROWS[e.key];
    // Lesson 39: Shift+arrows grow the range from its moving corner (Ctrl+Shift: to the edge). Never into the left
    // block: there it stops at the first column.
    if (dir && e.key !== 'Tab' && e.shiftKey) {
      e.preventDefault();
      if (!cursor.fieldId || cursor.index === POPPED) return; // ours: no range from a "Row filtered" row
      const next = step(rangeEnd ?? cursor, dir, toEdge);
      extendTo(next.fieldId === null ? { ...next, fieldId: navColumns[1] } : next);
      return;
    }
    if (dir) {
      e.preventDefault();
      if (dir === 'down' && !toEdge && cursor.index !== POPPED && cursor.index === lastRow) {
        setLastRowHint(cursor.fieldId !== null); // already on the last row: the hint instead of a move
        return;
      }
      moveTo(step(cursor, dir, toEdge && e.key !== 'Tab'));
      return;
    }
    if (e.key === 'Escape') {
      moveTo(null); // airtable.com: Esc lets go of the cell, and of the range
      return;
    }
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      if (cursor.index !== POPPED && cursor.index === lastRow) addBelow(cursor);
      return;
    }
    // Space opens the expanded record on airtable.com (lesson 50). Until then it only toggles a checkbox, and never
    // scrolls the grid (the browser's own Space)
    const record = cursor.index === POPPED ? popped?.record : recordAt(cursor.index); // lesson 47c
    const field = cursor.fieldId ? fieldsById.get(cursor.fieldId) : undefined;
    // Lesson 50: Space opens the expanded record (measured, lesson 38), also from the left block; on a checkbox
    // cell it still ticks (ours). Never the browser's own Space scroll.
    if (e.key === ' ') {
      e.preventDefault();
      if (record && field?.type !== 'checkbox') {
        expand(cursor.index, record);
        return;
      }
    }
    if (!record || !field) return; // the left block, or a row still loading
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    // Lesson 42: Backspace / Delete empty the cell (measured on a select cell: airtable.com's clearCells; the
    // other types: ours). AI, user and attachment cells aren't edited here.
    if (
      (e.key === 'Backspace' || e.key === 'Delete') &&
      (opensEditor(field) || field.type === 'checkbox' || field.type === 'multipleAttachments')
    ) {
      e.preventDefault();
      if (record.cells[field.id] != null) saveCell({ recordId: record.id, fieldId: field.id, value: null });
      return;
    }
    if (POPUP_EDITORS.has(field.type)) {
      // Enter opens the list / the calendar; a typed letter opens it with that letter as the search or the start of
      // the date (ours: not captured from a closed cell)
      if (e.key === 'Enter' || printable) {
        e.preventDefault();
        edit(cursor.index, field, e.key === 'Enter' ? '' : e.key);
      }
    } else if (field.type === 'multipleAttachments') {
      // lesson 44b (ours): Enter opens the upload window, like the 📎
      if (e.key === 'Enter') {
        e.preventDefault();
        setAttachTo({ recordId: record.id, fieldId: field.id });
      }
    } else if (field.type === 'checkbox') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle(record, field.id);
      }
    } else if (TEXT_EDITABLE.has(field.type)) {
      const text = cellText(record.cells[field.id]);
      if (e.key === 'Enter') {
        e.preventDefault();
        edit(cursor.index, field, text);
      } else if (printable) {
        // A printable key: the edit starts with it ADDED to the cell's text, as on airtable.com (measured).
        // A number field ignores keys that can't be part of a number.
        e.preventDefault();
        const typed = text + e.key;
        if (fitsTyping(field, typed)) edit(cursor.index, field, typed);
      }
    }
  }
  // Lesson 47c/48: the top of a record's row in the scroll box (the "Row filtered" row floats half a row above it).
  // From the virtualizer's own measurements, so it's right with group headers in between too. index = total (a new
  // row past the end): under the last line.
  function rowTop(index: number) {
    const line = toLine(index);
    const measured = line >= 0 ? virtualizer.measurementsCache[line] : undefined;
    if (measured) return measured.start;
    if (!layout) return HEAD_HEIGHT + index * rowHeight;
    const last = virtualizer.measurementsCache[layout.lines.length - 1];
    return last ? last.end : HEAD_HEIGHT;
  }

  // Lesson 48: the lines of a grouped grid that aren't records
  function renderLine(line: Exclude<LayoutLine, { kind: 'row' }>, key: React.Key) {
    if (line.kind === 'gap') return <div key={key} className="grid__group-gap" style={{ height: line.size }} />;
    if (line.kind === 'add') {
      return (
        <button
          key={key}
          type="button"
          className="grid__ghost grid__group-add"
          aria-label="Insert new record in group"
          onClick={() => addRow(primaryId ?? null, line.cells)}
        >
          <span className="grid__ghost-left">
            <span className="grid__ghost-plus">
              <AppIcon name="Plus" size={16} />
            </span>
          </span>
          <span className="grid__ghost-right" style={{ width: columnsWidth }} />
        </button>
      );
    }
    return (
      <GroupHeaderRow
        key={key}
        head={line}
        tableId={tableId}
        field={table?.fields.find((f) => f.id === line.fieldId)}
        fields={fields}
        frozenWidth={ACTIONS_WIDTH + frozenWidth}
        columnWidth={(id) => grid.getColumn(id)?.getSize() ?? DEFAULT_COLUMN_WIDTH}
        frozenLeft={frozenLeft}
        onToggle={() => collapse.toggle(line.key)}
      />
    );
  }

  // One drawn row (the virtual rows, and lesson 47c's "Row filtered" row with index POPPED). The props that compare
  // with cursor / range / fill need no special case for it: those hold POPPED exactly while it is the selected row.
  // Lesson 48: number = the row number shown (1.. inside its group); otherwise index + 1
  function renderRow(row: Row<RecordRow>, index: number, key: React.Key, isPopped = false, number?: number) {
    return (
      <GridRow
        key={key}
        row={row}
        index={index}
        number={number ?? index + 1}
        groupedIds={groupedIds}
        foundIds={isPopped ? undefined : foundRows.get(index)}
        foundCurrentId={!isPopped && currentMatch?.index === index ? currentMatch.fieldId : undefined}
        popped={isPopped}
        height={rowHeight}
        primaryId={primaryId}
        fieldsById={fieldsById}
        filteredIds={filteredIds}
        cursorFieldId={cursor?.index === index ? cursor.fieldId : undefined}
        editing={cursor?.index === index ? editing : null}
        hint={cursor?.index === index && lastRowHint}
        rangeFieldIds={range && index >= range.top && index <= range.bottom ? rangeFieldIds : null}
        fillFieldId={fill?.index === index ? fill.fieldId : undefined}
        sortedIds={sortedIds}
        frozenLeft={frozenLeft}
        lastFrozenId={lastFrozenId}
        checked={!isPopped && isChecked(index)}
        onCheck={isPopped ? () => {} : checkRow} // its number is hidden (measured): nothing to tick
        onPress={pressCell}
        onDragOver={dragOver}
        onClickCell={clickCell}
        onEdit={edit}
        onMenu={openMenu}
        onExpand={expand}
        onSave={(field, value) => saveCell({ recordId: row.id, fieldId: field.id, value })}
        onAddChoice={(field, name) =>
          addChoice.mutate(
            { recordId: row.id, fieldId: field.id, name },
            // lesson 47c: the "Row filtered" row's copy isn't in the cached pages useAddChoice changes
            {
              onSuccess: ({ record }) =>
                setPopped((cur) => (cur && cur.record.id === record.id ? { ...cur, record } : cur)),
            },
          )
        }
        onCloseEditor={closeEditor}
        people={people}
        onInvite={() => setInvite(true)}
        onAttach={(field) => setAttachTo({ recordId: row.id, fieldId: field.id })}
        onDropFiles={(field, files) => {
          // lesson 44b: files dropped on the selected attachment cell go straight in, one upload each
          for (const file of files) {
            uploadAttachment.mutate({
              recordId: row.id,
              fieldId: field.id,
              file,
              signal: new AbortController().signal,
              onProgress: () => {},
            });
          }
        }}
      />
    );
  }

  const loading = firstPage.isPending || !table;
  // The + row's right part spans the scrolling columns (all but the frozen ones) + 1 for the last right line,
  // like airtable.com (901 = 5 x 180 + 1)
  // Where the frozen part ends (its right line, the + row's left part, the summary bar's line, the divider): globals.css
  // reads it as var(--frozen-edge). 263 = 84 + 180 - 1 for only Name frozen at the default width.
  const frozenEdge = ACTIONS_WIDTH + (frozenWidth || DEFAULT_COLUMN_WIDTH) - 1;
  const columnsWidth = grid.getTotalSize() - frozenWidth + 1;
  // Spacers: the height of the rows above and below the drawn ones (item.start counts the header's 32px)
  const topSpace = items.length ? items[0].start - HEAD_HEIGHT : 0;
  const bottomSpace = items.length ? virtualizer.getTotalSize() - (items[items.length - 1].end - HEAD_HEIGHT) : 0;
  // The skeleton's cells: the columns' widths, or 3 default ones before the fields have loaded
  const visibleColumns = grid.getVisibleLeafColumns();
  const skeletonWidths = visibleColumns.length
    ? visibleColumns.map((c) => c.getSize())
    : [DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH];

  return (
    <FindTextContext value={search.text}>
    <div className="grid-wrap" style={{ '--frozen-edge': `${frozenEdge}px` } as React.CSSProperties}>
      <div
        ref={scrollRef}
        className={resizingId ? 'grid is-resizing' : 'grid'}
        role="grid"
        tabIndex={-1} // lesson 38: holds the keyboard focus while the selected row is still loading
        aria-label="Grid view"
        aria-rowcount={total + 1}
        aria-busy={loading}
        onKeyDown={onKeyDown}
        onScroll={() => {
          setGhostTip(null);
          // ours: a scroll closes (and saves) an open editor, so its row can't scroll away with the edit in it.
          // Not the grid's own scroll to the selection (lesson 38: Shift+Enter opens an editor, then scrolls to it).
          const own = Date.now() - autoScrolledAt.current < 300;
          if (editing && !own && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        }}
      >
        <div className="grid__inner">
          <div className={allChecked ? 'grid__head is-all-checked' : 'grid__head'} role="row" aria-rowindex={1}>
            <div className="grid__corner">
              {/* lesson 39: ticks every row. aria-checked "mixed" = only some are ticked (ours, like the labels) */}
              <button
                type="button"
                role="checkbox"
                aria-checked={allChecked ? true : checkedCount > 0 ? 'mixed' : false}
                aria-label={allChecked ? 'Deselect all rows' : 'Select all rows'}
                className={allChecked ? 'grid__check is-checked' : 'grid__check'}
                tabIndex={-1}
                disabled={loading}
                onClick={checkAll}
              >
                {allChecked && <AppIcon name="CheckBold" size={9} />}
              </button>
            </div>
            {grid.getHeaderGroups()[0].headers.map((header) => (
              <div
                key={header.id}
                role="columnheader"
                className={[
                  'grid__th',
                  header.column.id === primaryId && 'is-primary',
                  frozenLeft.has(header.column.id) && 'is-frozen', // lesson 46c: sticky
                  header.column.id === lastFrozenId && 'is-frozen-last', // its right line
                  header.column.getIsResizing() && 'is-resizing',
                  fieldMenu?.id === header.column.id && 'is-menu-open', // lesson 44: grey while its menu is open
                  sortedIds.has(header.column.id) && 'is-sorted', 
                  filteredIds.has(header.column.id) && 'is-filtered', // lesson 47a: a filtered column is green
                  groupedIds.has(header.column.id) && 'is-grouped', // lesson 48: a grouped column is light purple
                  foundHeaders.has(header.column.id) && 'is-found', // lesson 49: its NAME contains the find text
                  currentMatch?.index === null && currentMatch.fieldId === header.column.id && 'is-found-current',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ width: header.getSize(), left: frozenLeft.get(header.column.id) }}
                onContextMenu={(e) => {
                  const field = fieldsById.get(header.column.id);
                  if (!field) return;
                  e.preventDefault(); // no browser menu
                  openFieldMenu(field, e.currentTarget, false);
                }}
                onClick={(e) => {
                  const field = fieldsById.get(header.column.id);
                  if (field && (e.target as HTMLElement).closest('.grid__th-menu')) {
                    openFieldMenu(field, e.currentTarget, true);
                  } else if (fieldMenu) {
                    setFieldMenu(null); // a click elsewhere on its header closes the menu too
                  }
                }}
              >
                {flexRender(header.column.columnDef.header, header.getContext())}
                {/* the drag handle: 16px wide over the header's right line (8px each side), with a blue line in it
                    on hover and while dragging (CSS). getResizeHandler() starts TanStack's drag on mousedown. */}
                <div className="grid__resize" aria-hidden="true" onMouseDown={header.getResizeHandler()} />
              </div>
            ))}
            <button
              ref={addFieldRef}
              type="button"
              className={addingField ? 'grid__add-field is-open' : 'grid__add-field'}
              aria-label="Add field"
              aria-haspopup="dialog"
              aria-expanded={addingField}
              title="Add field"
              disabled={loading}
              onClick={() => setAddingField((open) => !open)}
            >
              <AppIcon name="Plus" size={16} />
            </button>
          </div>

          {loading ? (
            SKELETON_ROWS.map((i) => <SkeletonRow key={i} height={rowHeight} widths={skeletonWidths} frozen={frozenCount} />)
          ) : (
            <>
              <div style={{ height: topSpace }} />
              {items.map((item) => {
                // lesson 48: grouped, a line can be a group header, a group's "+" row or the gap between groups
                const line = layout?.lines[item.index];
                if (line && line.kind !== 'row') return renderLine(line, item.key);
                const index = line ? line.index : item.index;
                const record = recordAt(index);
                const row = record && rowsById[record.id];
                return row ? (
                  renderRow(row, index, item.key, false, line?.number)
                ) : (
                  <SkeletonRow
                    key={item.key}
                    index={index}
                    number={line?.number}
                    height={rowHeight}
                    widths={skeletonWidths}
                    frozen={frozenCount}
                  />
                );
              })}
              <div style={{ height: bottomSpace }} />
              {/* Lesson 47c: the "Row filtered" row, over the others, half a row above where it was (measured: -16
                  with 32px rows), never under the header. The tag hangs under it, at the left (sticky like the
                  frozen part, so it stays in view when the columns scroll). */}
              {popped && rowsById[popped.record.id] && (
                <div
                  className="grid__popped"
                  style={{ top: Math.max(rowTop(popped.index) - rowHeight / 2, HEAD_HEIGHT) }}
                >
                  {renderRow(rowsById[popped.record.id], POPPED, 'popped', true)}
                  <div className="grid__popped-strip">
                    <div className="grid__popped-tag">
                      <AppIcon name="FunnelSimple" size={16} />
                      Row filtered
                      <span className="grid__popped-help">
                        <AppIcon name="Question" size={16} />
                        <span className="grid__popped-tip" role="tooltip">
                          {POPPED_TITLE}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              )}
              {/* lesson 48: grouped, each group has its own + row instead */}
              {!layout && (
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
              )}
            </>
          )}
        </div>
      </div>
      {/* the frozen part's right edge: one line over the whole height, above the cells that scroll under it */}
      <div className="grid__frozen-edge" aria-hidden="true" />
      {/* Lesson 47b (measured): no row matches the filter */}
      {!loading && total === 0 && filter !== '' && (
        <div className="grid__filtered-empty">All records are filtered</div>
      )}
      {/* lesson 46c: drag the frozen edge to freeze more or fewer columns */}
      {!loading && freezeEdges.length > 0 && (
        <FreezeDivider edges={freezeEdges} count={frozenCount} onFreeze={(count) => freezeColumns.mutate({ count })} />
      )}
      <div className="grid__summary">
        {/* "100,003 records": the thousands comma is ours (not checked on airtable.com); "Adding…" is ours too.
            Lesson 39 (measured): "4 records selected" while rows are ticked, "6 cells selected" for a range. */}
        <span className="grid__count" aria-live="polite">
          {adding
            ? 'Adding records…'
            : loading
              ? ''
              : checkedCount > 0
                ? `${checkedCount.toLocaleString('en-US')} ${checkedCount === 1 ? 'record' : 'records'} selected`
                : range
                  ? `${((range.bottom - range.top + 1) * (range.right - range.left + 1)).toLocaleString('en-US')} cells selected`
                  : `${total.toLocaleString('en-US')} ${total === 1 ? 'record' : 'records'}`}
        </span>
      </div>
      {ghostTip && (
        <div className="grid__ghost-tip" role="tooltip" style={{ left: ghostTip.left, top: ghostTip.top }}>
          {GHOST_TIP}
        </div>
      )}
      {addingField && (
        <AddFieldPopup tableId={tableId} anchorRef={addFieldRef} onClose={() => setAddingField(false)} />
      )}

      {fieldMenu && (
        <FieldMenu
          field={fieldMenu}
          anchorRef={fieldAnchor}
          onClose={() => setFieldMenu(null)}
          onEdit={() => setEditingField(fieldMenu)}
          onDelete={() => removeField(fieldMenu)}
          onHide={() => showOrHide.mutate({ fieldIds: [fieldMenu.id], hidden: true })}
          onSort={(direction) => applySorts.mutate([{ fieldId: fieldMenu.id, direction }])}
          // lesson 48 (ours): the field becomes the next group level (nothing changes if it already is one, or at
          // the limit)
          onGroup={() => {
            if (groups.some((g) => g.fieldId === fieldMenu.id) || groups.length >= GROUP_MAX) return;
            applyGroups.mutate([...groups, { fieldId: fieldMenu.id, direction: 'asc' }]);
          }}
        />
      )}
      {editingField && (
        // key: another field = a fresh dialog (its form state starts from that field)
        <AddFieldPopup
          key={editingField.id}
          tableId={tableId}
          anchorRef={fieldAnchor}
          field={editingField}
          onClose={() => setEditingField(null)}
          onSaved={fieldSaved}
        />
      )}


      {expanded && (
        <ExpandedRecord
          key={expanded.index} // a fresh window per row: its own copy, scroll and focus
          tableId={tableId}
          query={recordQuery}
          index={expanded.index}
          total={total}
          start={expanded.record}
          fields={fields}
          people={people}
          onMove={(index) => setExpanded({ index })}
          onSave={(recordId, fieldId, value) => saveCell({ recordId, fieldId, value })}
          onDelete={(recordId) => {
            setExpanded(null);
            if (cursor?.index === expanded.index) moveTo(null); // the selected row is going
            deleteRecords.mutate([recordId]);
          }}
          // the same request as the record menu's Duplicate; once the copy is in the pages, the window shows it (ours)
          onDuplicate={(recordId) =>
            addRow(primaryId ?? null, undefined, { recordId, side: 'below', duplicate: true }, (index) =>
              setExpanded(index === null ? null : { index }),
            )
          }
          onAttach={(recordId, fieldId) => setAttachTo({ recordId, fieldId })}
          onInvite={() => setInvite(true)}
          onClose={() => {
            setExpanded(null);
            // the focus goes back to the grid (measured: back on the cell)
            (scrollRef.current?.querySelector<HTMLElement>('[data-cursor]') ?? scrollRef.current)?.focus({
              preventScroll: true,
            });
          }}
        />
      )}
      
      {invite && (
        <InviteUserDialog
          tableId={tableId}
          onClose={() => setInvite(false)} // the focus effect above puts the focus back on the selected cell
        />
      )}
      {attachTo && (
        <AttachmentDialog
          tableId={tableId}
          recordId={attachTo.recordId}
          fieldId={attachTo.fieldId}
          onClose={() => setAttachTo(null)}
        />
      )}

      {menu && (
        <RecordMenu
          at={{ left: menu.left, top: menu.top }}
          anchorRef={menuAnchor}
          count={menu.selection?.count}
          onClose={() => setMenu(null)}
          onExpand={() => expand(menu.index, menu.record)}
          onInsert={(how) =>
            addRow(
              primaryId ?? null,
              // grouped: a blank row starts with the row's group values, so it stays in that group (ours)
              how === 'duplicate' || !groups.length
                ? undefined
                : Object.fromEntries(groups.map((g) => [g.fieldId, menu.record.cells[g.fieldId] ?? null])),
              { recordId: menu.recordId, side: how === 'above' ? 'above' : 'below', duplicate: how === 'duplicate' },
            )
          }
          onDelete={() => {
            moveTo(null);
            if (!menu.selection) {
              deleteRecords.mutate([menu.recordId]);
              return;
            }
            setChecked(NONE_CHECKED);
            checkAnchor.current = null;
            deleteRows.mutate(menu.selection.ranges);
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
    </FindTextContext>
  );
}

// One record's row

// One record's row: the left block (grab, number / checkbox on hover, expand) + one cell per column.
// cursorFieldId = the selected cell's column when the selected cell is in this row (null = the left block,
// undefined = not in this row); editing: it is being edited; hint: the last-row hint shows in it.
// Lesson 39: rangeFieldIds = the columns of the range when this row is inside it; fillFieldId = the cell with the
// fill handle; checked = the row is ticked.
function GridRow({
  row,
  index,
  popped,
  number,
  groupedIds,
  foundIds,
  foundCurrentId,
  height,
  primaryId,
  fieldsById,
  cursorFieldId,
  editing,
  hint,
  rangeFieldIds,
  fillFieldId,
  sortedIds,
  checked,
  frozenLeft,
  lastFrozenId,
  onCheck,
  onPress,
  onDragOver,
  onClickCell,
  onEdit,
  onMenu,
  onExpand,
  onSave,
  onAddChoice,
  onCloseEditor,
  people,
  onInvite,
  onAttach,
  onDropFiles,
  filteredIds,
}: {
  row: Row<RecordRow>;
  index: number;
  popped: boolean; // lesson 47c: the "Row filtered" row (index POPPED): no row number, the expand button shown
  number: number; // lesson 48: the row number shown (restarts in each group)
  foundIds: ReadonlySet<string> | undefined; // lesson 49: this row's cells that contain the find text
  foundCurrentId: string | undefined; // lesson 49: the current match's column, when it is in this row
  groupedIds: ReadonlySet<string>;
  height: number;
  primaryId: string | undefined;
  fieldsById: Map<string, FieldSummary>;
  cursorFieldId: string | null | undefined;
  editing: { startText: string } | null;
  hint: boolean;
  rangeFieldIds: ReadonlySet<string> | null;
  fillFieldId: string | null | undefined;
  sortedIds: ReadonlySet<string>;
  frozenLeft: ReadonlyMap<string, number>;
  lastFrozenId: string | undefined;
  checked: boolean;
  onCheck: (index: number, shift: boolean) => void;
  onPress: (index: number, field: FieldSummary, e: React.MouseEvent) => void;
  onDragOver: (index: number, field: FieldSummary, e: React.MouseEvent) => void;
  onClickCell: (record: RecordRow, field: FieldSummary) => void;
  onEdit: (index: number, field: FieldSummary, startText: string) => void;
  onMenu: (index: number, record: RecordRow, field: FieldSummary, e: React.MouseEvent<HTMLElement>) => void;
  onExpand: (index: number, record: RecordRow) => void; // lesson 50: the ↗ button
  onSave: (field: FieldSummary, value: unknown) => void;
  onAddChoice: (field: FieldSummary, name: string) => void;
  onCloseEditor: (exit: EditorExit) => void;
  people: Collaborator[];
  onInvite: () => void;
  onAttach: (field: FieldSummary) => void;
  onDropFiles: (field: FieldSummary, files: File[]) => void;
  filteredIds: ReadonlySet<string>;
}) {
  const actionsSelected = cursorFieldId === null;
  return (
    <div
      role="row"
      aria-rowindex={popped ? undefined : index + 2}
      aria-selected={checked}
      aria-description={popped ? 'Row filtered' : undefined}
      data-record-id={popped ? undefined : row.original.id}
      className={['grid__row', checked && 'is-checked', popped && 'is-popped'].filter(Boolean).join(' ')}
      style={{ height }}
    >
      {/* the left block: selectable by the keyboard (← from the first column), with the same ring as a cell */}
      <div
        role="toolbar"
        aria-label={popped ? 'Filtered row actions' : `Row ${index + 1} actions`}
        className={actionsSelected ? 'grid__actions is-cursor' : 'grid__actions'}
        tabIndex={actionsSelected ? 0 : undefined}
        data-cell=""
        data-cursor={actionsSelected ? '' : undefined}
      >
        <span className="grid__grab" aria-hidden="true">
          <AppIcon name="DotsSixVertical" size={12} />
        </span>
        <span className="grid__num">
          <span className="grid__num-text">{number}</span>
          {/* lesson 39 (measured): a real checkbox, "Select row N" / "Deselect row N", blue with a white tick */}
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={`${checked ? 'Deselect' : 'Select'} row ${index + 1}`}
            className={checked ? 'grid__check is-checked' : 'grid__check'}
            tabIndex={-1}
            onClick={(e) => onCheck(index, e.shiftKey)}
          >
            {checked && <AppIcon name="CheckBold" size={9} />}
          </button>
        </span>
        <span className="grid__expand-box">
          <button
            type="button"
            className="grid__expand"
            aria-label="Expand row"
            onClick={() => onExpand(index, row.original)}
          >
            <AppIcon name="ArrowsOutSimple" size={16} />
          </button>
        </span>
      </div>
      {row.getVisibleCells().map((cell) => {
        const field = fieldsById.get(cell.column.id);
        if (!field) return null;
        const isCursor = cell.column.id === cursorFieldId;
        const isEditing = isCursor && editing !== null;
        const isInRange = !!rangeFieldIds?.has(field.id);
        const hasFill = field.id === fillFieldId && !isEditing;
        const className = [
          'grid__td',
          field.id === primaryId && 'is-primary',
          frozenLeft.has(field.id) && 'is-frozen',
          field.id === lastFrozenId && 'is-frozen-last',
          sortedIds.has(field.id) && 'is-sorted',
          isCursor && 'is-cursor',
          isEditing && 'is-editing',
          isInRange && 'is-in-range',
          hasFill && 'has-fill',
          filteredIds.has(field.id) && 'is-filtered',
          groupedIds.has(field.id) && 'is-grouped',
          !!foundIds?.has(field.id) && 'is-found',
          field.id === foundCurrentId && 'is-found-current',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          // tabIndex: -1 = focusable by a click (so it gets the keys), 0 = the selected cell is also reached by Tab
          <div
            key={cell.id}
            role="gridcell"
            aria-selected={isCursor || isInRange}
            tabIndex={isCursor ? 0 : -1}
            className={className}
            style={{ width: cell.column.getSize(), left: frozenLeft.get(field.id) }}
            data-cell=""
            data-cursor={isCursor ? '' : undefined}
            onMouseDown={(e) => onPress(index, field, e)}
            onMouseEnter={(e) => onDragOver(index, field, e)}
            onClick={() => onClickCell(row.original, field)}
            onContextMenu={(e) => onMenu(index, row.original, field, e)}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest(EDITOR_PARTS)) return; // a double-click in the open list
              if (TEXT_EDITABLE.has(field.type)) onEdit(index, field, cellText(cell.getValue()));
              if (POPUP_EDITORS.has(field.type)) onEdit(index, field, ''); // lessons 42-43
            }}
          >
            {isEditing && field.type === 'singleSelect' ? (
              <SelectCellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onAddChoice={(name) => onAddChoice(field, name)}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isEditing && field.type === 'singleCollaborator' ? (
              <UserCellEditor
                field={field}
                value={cell.getValue()}
                people={people}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onInvite={onInvite}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isCursor && field.type === 'multipleSelects' ? (
              <MultiSelectCell
                field={field}
                value={cell.getValue()}
                open={isEditing}
                startText={editing?.startText ?? ''}
                onOpen={() => onEdit(index, field, '')}
                onSave={(value) => onSave(field, value)}
                onAddChoice={(name) => onAddChoice(field, name)}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isCursor && field.type === 'multipleAttachments' ? (
              <AttachmentCellBar
                files={cell.getValue()}
                onAttach={() => onAttach(field)}
                onDropFiles={(files) => onDropFiles(field, files)}
              />
            ) : isEditing && field.type === 'date' ? (
              <DateCellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText || null}
                onSave={(value) => onSave(field, value)}
                onClose={onCloseEditor}
              />
            ) : isEditing ? (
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
            {isCursor && (field.type === 'multilineText' || field.type === 'multipleAttachments') && (
              <button type="button" className="grid-cell__expand" aria-label="Expand cell" tabIndex={-1}>
                <AppIcon name="ArrowsOutSimple" size={16} />
              </button>
            )}
            {hasFill && <span className="grid-cell__fill" aria-hidden="true" />}
            {isCursor && !isEditing && hint && <span className="grid-cell__hint">{LAST_ROW_HINT}</span>}
          </div>
        );
      })}
    </div>
  );
}

// Lesson 44b: the selected attachment cell (measured, scratchpad base24/ c180): a 24px 📎 button (grey .05, radius
// 3, 2px right gap) that opens the "Add attachment" window, then "↓ Drop files here" (11px/18 500 at .5) when the
// cell is empty, or its files (ours). Files dropped on it are uploaded at once (the text says so; ours: not tried).
function AttachmentCellBar({
  files,
  onAttach,
  onDropFiles,
}: {
  files: unknown;
  onAttach: () => void;
  onDropFiles: (files: File[]) => void;
}) {
  const list = Array.isArray(files) ? (files as Attachment[]) : [];
  return (
    <div
      className="grid-cell__attach-bar"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault(); // allow the drop (else the browser opens it)
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) onDropFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <button type="button" className="grid-cell__attach" aria-label="Add attachment" tabIndex={-1} onClick={onAttach}>
        <AppIcon name="Paperclip" size={16} />
      </button>
      {list.length ? (
        <AttachmentThumbs files={list} />
      ) : (
        <span className="grid-cell__drop">
          <AppIcon name="ArrowCircleDown" size={16} />
          <span className="grid-cell__drop-text">Drop files here</span>
        </span>
      )}
    </div>
  );
}

// A row whose page hasn't loaded yet (or the first load): its number if known, grey bars in the cells
function SkeletonRow({
  index,
  number,
  height,
  widths,
  frozen,
}: {
  index?: number;
  number?: number; // lesson 48: the number inside its group
  height: number;
  widths: number[];
  frozen: number;
}) {
  return (
    <div className="grid__row" style={{ height }} aria-hidden="true">
      <div className="grid__actions">
        {index !== undefined && (
          <>
            <span className="grid__grab" />
            <span className="grid__num">
              <span className="grid__num-text">{number ?? index + 1}</span>
            </span>
          </>
        )}
      </div>
      {widths.map((width, j) => {
        // the first `frozen` cells stay put like the real ones (lesson 46c)
        const left = j < frozen ? ACTIONS_WIDTH + widths.slice(0, j).reduce((sum, w) => sum + w, 0) : undefined;
        const className = ['grid__td', j === 0 && 'is-primary', j < frozen && 'is-frozen', j === frozen - 1 && 'is-frozen-last']
          .filter(Boolean)
          .join(' ');
        return (
          <div key={j} className={className} style={{ width, left }}>
            <Skeleton width="60%" height={12} />
          </div>
        );
      })}

    </div>
  );
}

// A column header: type icon, name (cut with "…"), the bell on user fields, the ⌄ menu button (shown on hover) and
// the name tooltip (CSS, on hover), all measured on airtable.com.
// Lesson 48: a group's header line (measured, scratchpad base32/): 48 tall, the grid's grey rgb(246,248,252).
// Left (sticky, as wide as the frozen part): the ⌄ button (32 wide, px 8; turned when collapsed), the field name
// (9px caps, ls .9, grey) over the value (14px/18 600; a select as its pill; empty "(Empty)" = ours), the count at the
// right (11px grey, m 0 15 0 20) over a fade. Then one cell per scrolling column: a number column shows "Sum" and
// its total (measured), the others nothing (airtable.com: "Summary" on hover, not built). Inner levels indent 16.
function GroupHeaderRow({
  head,
  tableId,
  field,
  fields,
  frozenWidth,
  columnWidth,
  frozenLeft,
  onToggle,
}: {
  head: GroupHead;
  tableId: string;
  field: FieldSummary | undefined;
  fields: FieldSummary[];
  frozenWidth: number;
  columnWidth: (fieldId: string) => number;
  frozenLeft: ReadonlyMap<string, number>;
  onToggle: () => void;
}) {
  const empty = head.value === null || (Array.isArray(head.value) && head.value.length === 0);
  const name = field?.name ?? '';
  const indent = head.levels > 1 ? head.level * 16 : 16; // measured: one level = ml 16; two = 0 then 16
  return (
    <div
      role="row"
      className={[
        'grid__group-head',
        head.level === head.levels - 1 && 'is-innermost',
        head.collapsed && 'is-collapsed',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ height: head.size }}
    >
      <div className="grid__group-label" style={{ width: frozenWidth }}>
        <button
          type="button"
          className="grid__group-toggle"
          style={{ marginLeft: indent }}
          aria-expanded={!head.collapsed}
          aria-label={`${name}: ${empty ? 'Empty' : cellText(head.value) || 'value'}. ${
            head.collapsed ? 'Collapsed. Press to expand group' : 'Expanded. Press to collapse group'
          }`}
          onClick={onToggle}
        >
          <AppIcon name="ChevronDown" size={16} />
        </button>
        <div className="grid__group-text">
          <p className="grid__group-name">{name}</p>
          <div className="grid__group-value">
            {empty || !field ? (
              <span className="grid__group-empty">(Empty)</span>
            ) : (
              <GridCell tableId={tableId} field={field} value={head.value} />
            )}
          </div>
        </div>
        <div className="grid__group-count">
          <p>{head.count.toLocaleString('en-US')}</p>
        </div>
      </div>
      {fields
        .filter((f) => !frozenLeft.has(f.id))
        .map((f) => {
          const sum = head.sums[f.id];
          return (
            <div key={f.id} className="grid__group-cell" style={{ width: columnWidth(f.id) }}>
              {f.type === 'number' && sum !== undefined && (
                <span className="grid__group-sum">
                  <span className="grid__group-sum-label">Sum</span>
                  {sum === null ? '' : formatNumber(sum, f.options)}
                </span>
              )}
            </div>
          );
        })}
    </div>
  );
}

function GridHeader({ field }: { field: FieldSummary }) {
  return (
    <>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="grid__th-icon" />
      <span className="grid__th-name">
        {/* lesson 49: a matching NAME only tints the header (is-found); airtable.com marks no letters in it */}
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