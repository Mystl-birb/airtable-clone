// What is selected in the grid and how it moves, three hooks (split out of Grid.tsx):
// - useGridCellSelection: the selected cell, the range, the ticked rows, the "Row filtered" row
// - useGridFocusAndScrollToSelection: keeps the selection (and the find match) in view and in focus
// - useGridRowSlideAnimations: rows slide to their new place (FLIP)
import { useEffect, useRef, useState, type RefObject, useLayoutEffect } from 'react';
import type { GroupLayout } from '@/lib/views/groupLayout';
import type { RecordQuery, RowRange } from '@/lib/records/useRecords';
import {
  NONE_CHECKED,
  POPPED,
  toRanges,
  type CellPos,
  type Checked,
  type Direction,
  type Editing,
  type Popped,
  ACTIONS_WIDTH,
  EDITOR_PARTS,
} from './gridConstantsAndTypes';
import type { FindMatch } from '@/lib/views/useFindInView';
import type { useGridRecordPagesAndScrolling, useGridTanstackTableColumns } from './useGridRecordsColumnsAndFind';

// What is selected in the grid (split out of Grid.tsx): the selected cell (lesson 38), whether it is being edited,
// the range of cells (lesson 39), the ticked rows (lesson 39) and the "Row filtered" row (lesson 47c). Plus the moves:
// moveTo (every way of selecting goes through it), step (one arrow-key step), extendTo (grow the range).
export function useGridCellSelection({
  recordQuery,
  total,
  layout,
  toLine,
  navColumns,
}: {
  recordQuery: RecordQuery;
  total: number;
  layout: GroupLayout | null;
  toLine: (index: number) => number;
  navColumns: (string | null)[]; // the columns in keyboard order: the left block (null), then the fields
}) {
  // The selected cell, and whether it is being edited (only the selected cell can be)
  const [cursor, setCursor] = useState<CellPos | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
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
  const [rangeEnd, setRangeEnd] = useState<CellPos | null>(null);
  const [checked, setChecked] = useState<Checked>(NONE_CHECKED);
  const checkAnchor = useRef<number | null>(null); // the last clicked checkbox (Shift+click ticks from there)
  const dragging = useRef(false); // the mouse button is down after a press on a cell (a range drag)
  const onSameClick = useRef<'toggle' | 'edit' | null>(null); // what the click after a press on the selected cell does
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
  function step(pos: CellPos, dir: Direction, toEdge = false): CellPos {
    const next = rawStep(pos, dir, toEdge);
    if (!layout || (dir !== 'up' && dir !== 'down') || next.index < 0 || toLine(next.index) >= 0) return next;
    // toEdge (Ctrl+↑/↓) went to the very first / last row: search back inwards from there
    const delta = (dir === 'down') === !toEdge ? 1 : -1;
    for (let i = next.index; i >= 0 && i <= lastRow; i += delta) if (toLine(i) >= 0) return { ...next, index: i };
    return pos;
  }
  function rawStep(pos: CellPos, dir: Direction, toEdge = false): CellPos {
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
    moveTo(null);
    checkAnchor.current = null;
    setChecked(allChecked ? NONE_CHECKED : { all: true, rows: new Set() });
  }
  function clearChecked() {
    setChecked(NONE_CHECKED);
    checkAnchor.current = null;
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

  return {
    cursor,
    setCursor,
    editing,
    setEditing,
    lastRowHint,
    setLastRowHint,
    popped,
    setPopped,
    rangeEnd,
    setRangeEnd,
    setChecked,
    dragging,
    onSameClick,
    lastRow,
    moveTo,
    step,
    range,
    rangeFieldIds,
    inRange,
    fill,
    isChecked,
    checkedCount,
    allChecked,
    extendTo,
    blurEditor,
    checkRow,
    checkAll,
    clearChecked,
    checkedRanges,
  };
}

export type GridCellSelection = ReturnType<typeof useGridCellSelection>;

// Keeping the selection in view and in focus (split out of Grid.tsx):
// - lesson 38: the selected cell scrolls into view (rows by the virtualizer, columns by hand past the frozen part);
// - lesson 49: so does the current find match;
// - the keyboard focus follows the selected cell;
// - lesson 47c: a press anywhere but the "Row filtered" row hides it.
export function useGridFocusAndScrollToSelection({
  scrollRef,
  data,
  cols,
  selection: sel,
  find,
  live,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  data: ReturnType<typeof useGridRecordPagesAndScrolling>;
  cols: ReturnType<typeof useGridTanstackTableColumns>;
  selection: GridCellSelection;
  find: { currentMatch: FindMatch | undefined };
  live: RefObject<{ cursor: CellPos | null; popped: Popped | null; recordAt: unknown; query: RecordQuery }>;
}) {
  // When the grid last scrolled to the selection by itself: such a scroll must not close a just-opened editor
  const autoScrolledAt = useRef(0);
  const { cursor, rangeEnd, editing, popped } = sel;

  // Bring a row and a column into view. Rows: the virtualizer ('auto' = only if it's not already visible). Columns:
  // by hand, because the frozen columns cover the left part of the scroll box: a column must end up right of them,
  // or inside the right edge. column.getStart() = the column's x among the columns.
  // index null = a column only (a field NAME match: the header is always on screen).
  function scrollIntoView(index: number | null, fieldId: string | null) {
    autoScrolledAt.current = Date.now();
    // lesson 47c: the "Row filtered" row is already where the user is looking (it has no row of its own to scroll to)
    if (index !== null && index !== POPPED && data.toLine(index) >= 0) {
      data.virtualizer.scrollToIndex(data.toLine(index), { align: 'auto' });
    }
    const el = scrollRef.current;
    const column = fieldId && !cols.frozenLeft.has(fieldId) ? cols.grid.getColumn(fieldId) : undefined;
    if (!el || !column) return;
    const frozen = ACTIONS_WIDTH + cols.frozenWidth; // lesson 46c: every frozen column covers the left part
    const left = ACTIONS_WIDTH + column.getStart();
    const right = left + column.getSize();
    if (left < el.scrollLeft + frozen) el.scrollLeft = left - frozen;
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
  }
  // Lesson 39: with a range, its moving corner is the part to keep in view (Shift+arrows). Not during a mouse drag
  // (ours): scrolling would slide other cells under the mouse, grow the range again and keep scrolling.
  const seen = rangeEnd ?? cursor;
  useEffect(() => {
    if (!seen || (rangeEnd && sel.dragging.current)) return; // a plain click still scrolls its cell into view
    scrollIntoView(seen.index, seen.fieldId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the selection moves, not on every render
  }, [seen?.index, seen?.fieldId]);
  // Lesson 49: a new current match (typing, Enter, the arrows) scrolls into view; the selection and the focus stay
  const { currentMatch } = find;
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

  // Lesson 47c fix (user): a press ANYWHERE but the "Row filtered" row hides it, not only another row (the empty
  // grid under the rows, the header, the toolbar, outside the grid). Its own editor parts (portals) and menus
  // opened from it (right-click) don't count. The selection goes with it: its row is gone.
  const hidePopped = useRef(() => {});
  hidePopped.current = () => {
    sel.blurEditor(); // its open editor saves first (on blur), or moveTo would remove it unsaved
    sel.moveTo(null);
  };
  const { setPopped } = sel;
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
  }, [popped, live, setPopped]);

  return { autoScrolledAt };
}

// Rows slide to their new place instead of jumping (split out of Grid.tsx; user, 2026-12-30; ours, airtable.com's
// motion not measured): a filter, sort, delete, a new row, the "Row filtered" row leaving the list. The FLIP trick:
// after each render, compare every drawn row's top with where it was last time (by record id); a row that moved is
// drawn back at its old place with a transform and animated to its new one. Only rows that are drawn both times can
// slide; a row seen within the last second counts too, and while only skeletons are drawn (a new sort / filter
// loading) the last places are kept. A row height change moves everything: no slide then.
// Python comparison: a dict {record_id: (top, seen_at)} kept between frames.
// The slides ignore reduced motion on purpose (user: airtable.com's rows slide with Windows animations off too).
export function useGridRowSlideAnimations({
  scrollRef,
  rowHeight,
  poppedId,
  poppedTop,
  headHeight,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  rowHeight: number;
  headHeight: number;
  poppedId: string | undefined; // the "Row filtered" row's record
  poppedTop: () => number; // the top of the place it popped from
}) {
  // The "Row filtered" row slides up from its own place to where it floats, half a row higher (user: airtable.com's
  // slides upward; ours jumped there). Runs once each time a row pops (its record id changes), not on its edits.
  useLayoutEffect(() => {
    const el = poppedId ? scrollRef.current?.querySelector<HTMLElement>('.grid__popped') : null;
    if (!el) return;
    const top = poppedTop();
    const from = top - Math.max(top - rowHeight / 2, headHeight);
    if (from > 0) {
      el.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], {
        duration: 200,
        easing: 'ease-out',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another row pops
  }, [poppedId]);

  const rowTops = useRef(new Map<string, { top: number; at: number }>());
  const lastRowHeight = useRef(rowHeight);
  const lastHeadHeight = useRef(headHeight); // lesson 37b: rows follow a header drag at once, no slide
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const now = performance.now();
    const prev = rowTops.current;
    const next = new Map<string, { top: number; at: number }>();
    const slide = lastRowHeight.current === rowHeight && lastHeadHeight.current === headHeight;
    lastRowHeight.current = rowHeight;
    lastHeadHeight.current = headHeight;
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
}
