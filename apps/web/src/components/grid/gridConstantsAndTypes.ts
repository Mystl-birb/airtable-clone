// Constants, types and small helpers that several grid files share (split out of Grid.tsx so no file passes 400
// lines). Nothing here holds state.
import type { Collaborator, FieldSummary, RecordPage, RecordRow } from '@airtable/contract';
import { TEXT_EDITABLE } from '@/components/cell-editors/CellEditor';
import type { RecordQuery, RowRange } from '@/lib/records/useRecords';

export const EMPTY_PEOPLE: Collaborator[] = []; // one array while the users load, so the rows' props stay the same
export const SKELETON_ROWS = [0, 1, 2]; // ours: 3 grey rows while the first page loads (a new base has 3 records)
export const ACTIONS_WIDTH = 84; // the left block of each row (grab, number, expand): the frozen part = this + Name
export const HEAD_HEIGHT = 32; // the sticky header row: the rows start 32px down inside the scroll box
export const OVERSCAN = 10; // ours: rows drawn above and below the visible ones, so a fast scroll doesn't show gaps
export const SETTLE_MS = 150; // ours: fetch pages only once the scroll position has stayed still this long
// Kept free under a row scrolled into view from below: the + row (31 + its line) and the 80px under it (ours), so
// after adding a record the + row stays visible above the Add pill
export const BOTTOM_ROOM = 32 + 80;
export const GHOST_TIP = 'You can also insert a new record anywhere by pressing Shift-Enter'; // airtable.com's tooltip
export const LAST_ROW_HINT = 'To add a new row, press Shift-Enter'; // airtable.com: shown in the cell on ↓ at the last row
// The arrow keys → the direction the selection moves (Python comparison: a dict lookup instead of an if / elif chain)
export type Direction = 'up' | 'down' | 'left' | 'right';
export const ARROWS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

// The selected cell (lesson 38): the row's place in the table + the column's field id. fieldId null = the row's left
// block (number, checkbox, expand), which ← can reach on airtable.com. A row number, not a record id, because the
// keyboard can jump to rows whose page hasn't loaded yet (Ctrl+↓ in 100k rows): their record id isn't known.
export type CellPos = { index: number; fieldId: string | null };

// Lesson 47c "Row filtered" (measured, scratchpad base30 + base31): a row that an edit (or a new row) puts outside
// the view's filter doesn't vanish while it is selected. The view's count already leaves it out and the rows below
// move up, but the row stays drawn half a row above its old place, over its neighbours, with an orange 2px ring
// and an orange "Row filtered" tag under it. ←/→ inside it keep it; selecting another row (↑/↓, a click), Esc, or
// anything else that lets go of the selection hides it (its title says so). Its ⓘ only explains (no click action).
// While it shows, the selected cell's row is POPPED (-1, never a real row number): the drawn rows all compare
// cursor.index with their own index, so none of them thinks it holds the cursor, without a check in each place.
// index = where it was (row numbers of the rows below it now start there), query = the view it belongs to.
export const POPPED = -1;
export type Popped = { record: RecordRow; index: number; query: RecordQuery };
export const POPPED_TITLE =
  "This row is no longer visible based on this view's filters, and will be hidden when you select another row";

// The ticked rows (lesson 39). "Select all" in 100k rows must not build a set of 100k numbers, so it is stored the
// other way round: all = every row is ticked EXCEPT the ones in rows; otherwise only the ones in rows are ticked.
// Python comparison: a set, plus a flag that flips its meaning (like "everything but these").
export type Checked = { all: boolean; rows: ReadonlySet<number> };
export const NONE_CHECKED: Checked = { all: false, rows: new Set() };

// The cell being edited: startText = what the editor starts with (the cell's text, plus the key that started it)
export type Editing = { startText: string };

// Sorted row numbers → ranges of neighbours: [1,2,3,7] → [{1-3},{7-7}] (what the delete route takes)
export function toRanges(sorted: number[]): RowRange[] {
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
export const POPUP_EDITORS = new Set<FieldSummary['type']>([
  'singleSelect',
  'date',
  'singleCollaborator',
  'multipleSelects',
]);
export const opensEditor = (field: FieldSummary) => TEXT_EDITABLE.has(field.type) || POPUP_EDITORS.has(field.type);

// An open editor's own parts: a press or right-click there is the editor's, not the cell's. The select list (lesson
// 42) and the date's calendar and time list (lesson 43) are drawn in .app (a portal), but React still bubbles their
// events to the cell. Lesson 44b: the user list, and an attachment cell's 📎 button (it opens the upload window).
export const EDITOR_PARTS =
  '.cell-editor, .select-editor, .choice-popover, .date-editor, .date-picker, .time-list, .user-popover, .grid-cell__attach, ' +
  '.multi-editor';

// useQueries' `combine`: keep only each page's data. Defined once out here (a stable function), so TanStack Query
// hands back the SAME array until a page actually changes, and the useMemo after it doesn't redo its work every render.
export const pageData = (results: { data?: RecordPage | null }[]) => results.map((r) => r.data);

