// Everything the user does to the grid's records (split out of Grid.tsx):
// - useGridCellClicksAndSaving: mouse presses on cells, dragging a range, saving a cell
// - handleGridKeyDown: the keyboard shortcuts (arrows, Tab, Enter, Esc, Space, Shift+Enter...)
// - useGridAddRecord: adding a record (+ row, pill, Shift+Enter, a group's +, insert / duplicate) + the + row's tooltip
// - useGridHeaderHeightResize: dragging a header's bottom edge = the whole header row's height (lesson 37b)
import { useLayoutEffect, useRef, type RefObject, useState } from 'react';
import { MAX_HEADER_HEIGHT, MIN_HEADER_HEIGHT, type FieldSummary, type RecordRow } from '@airtable/contract';
import { useHeaderHeight, useResizeHeader } from '@/lib/views/useColumnWidths';
import {
  setCell,
  useUpdateCell,
  type CellChange,
  type RecordQuery,
  generateKey,
  useAddRecord,
  type AddRecordInput,
} from '@/lib/records/useRecords';
import { EDITOR_PARTS, NONE_CHECKED, POPPED, POPUP_EDITORS, ARROWS, opensEditor } from './gridConstantsAndTypes';
import type { GridCellSelection } from './useGridSelectionFocusAndRowSlides';
import { TEXT_EDITABLE, cellText, fitsTyping } from '@/components/cell-editors/CellEditor';
import { useIsMutating } from '@tanstack/react-query';

// Mouse presses on cells and cell saves (split out of Grid.tsx): selecting by mousedown, dragging a range (lesson
// 39), the click that ticks a checkbox or opens a popup editor, and saveCell, which every cell save goes through
// (lesson 47c: it also makes or ends the "Row filtered" row).
export function useGridCellClicksAndSaving({
  tableId,
  recordQuery,
  selection: sel,
  recordAt,
  closeRecordMenu,
}: {
  tableId: string;
  recordQuery: RecordQuery;
  selection: GridCellSelection;
  recordAt: (index: number) => RecordRow | undefined;
  closeRecordMenu: () => void;
}) {
  const updateCell = useUpdateCell(tableId, recordQuery);
  const { cursor, popped } = sel;

  // Lesson 47c: the state as of the last render, for answers that arrive later (a save's answer can't use the
  // values its function closed over: the selection may have moved since). Updated after every render.
  const live = useRef({ cursor, popped, recordAt, query: recordQuery });
  useLayoutEffect(() => {
    live.current = { cursor, popped, recordAt, query: recordQuery };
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
      sel.setPopped((cur) => (cur && cur.record.id === change.recordId ? { ...cur, record: fn(cur.record) } : cur));
    if (p) patchPopped((r) => setCell(r, change.fieldId, change.value));
    updateCell.mutateAsync({ ...change, locate: !!p }).then(
      ({ record, visible, index }) => {
        const now = live.current;
        if (!query.filter || now.query !== query || !now.cursor) return;
        const cur = now.cursor;
        if (cur.index === POPPED && now.popped?.record.id === record.id) {
          if (visible && index !== null) {
            sel.setPopped(null);
            sel.setCursor({ index, fieldId: cur.fieldId });
          } else if (!visible) {
            patchPopped(() => record);
          }
        } else if (!visible && cur.index !== POPPED && now.recordAt(cur.index)?.id === record.id) {
          sel.setPopped({ record, index: cur.index, query });
          sel.setCursor({ index: POPPED, fieldId: cur.fieldId });
          sel.setRangeEnd(null);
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
    sel.moveTo({ index, fieldId: field.id });
    sel.setEditing({ startText });
  };

  // The mouse button goes down on a cell (lesson 39 moved this from the click to the mousedown, so a drag can start
  // here): selects the cell and starts a drag. Shift = the range grows to this cell instead. Clicking a cell clears
  // the ticked rows (measured). A checkbox cell that was already selected is ticked by the click that follows
  // (airtable.com: the first click on a checkbox only selects it); a select cell opens its list (measured, lesson 42).
  // Only the left button; never inside the editor.
  function pressCell(index: number, field: FieldSummary, e: React.MouseEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(EDITOR_PARTS)) return;
    sel.blurEditor();
    closeRecordMenu(); // a click on the right-clicked cell itself closes its menu too
    const pos = { index, fieldId: field.id };
    if (e.shiftKey && cursor?.fieldId && cursor.index !== POPPED && index !== POPPED) {
      e.preventDefault(); // no text selected by the Shift+click
      sel.extendTo(pos);
      return;
    }
    sel.setChecked(NONE_CHECKED);
    const same = cursor?.index === index && cursor.fieldId === field.id;
    const once = same && !sel.rangeEnd;
    sel.onSameClick.current =
      once && field.type === 'checkbox' ? 'toggle' : once && POPUP_EDITORS.has(field.type) ? 'edit' : null;
    sel.dragging.current = true;
    if (same) {
      sel.setRangeEnd(null);
      sel.setLastRowHint(false);
    } else {
      sel.moveTo(pos);
    }
  }
  // The mouse moves onto a cell with the button still down (buttons === 1: only the left one): the range grows to it
  function dragOver(index: number, field: FieldSummary, e: React.MouseEvent) {
    if (!sel.dragging.current) return;
    if (e.buttons !== 1) sel.dragging.current = false; // the button was let go outside the window
    else if (cursor?.fieldId && cursor.index !== POPPED && index !== POPPED) sel.extendTo({ index, fieldId: field.id });
  }
  function clickCell(record: RecordRow, field: FieldSummary) {
    const action = sel.onSameClick.current;
    sel.onSameClick.current = null;
    if (action === 'toggle') toggle(record, field.id);
    if (action === 'edit' && cursor) edit(cursor.index, field, '');
  }

  return { live, saveCell, toggle, edit, pressCell, dragOver, clickCell };
}

// The grid's keyboard (lesson 38, split out of Grid.tsx): keys pressed on the selected cell or the grid itself (an
// open editor handles its own keys). Keys typed into anything else inside the grid (a header's menu button…) are left
// alone. e.preventDefault stops the key doing its usual thing too: arrows / Space scrolling the grid, Tab leaving it,
// or the typed letter landing in the editor a second time.
export type GridKeyboardContext = {
  scrollRef: RefObject<HTMLDivElement | null>;
  selection: GridCellSelection;
  navColumns: (string | null)[];
  recordAt: (index: number) => RecordRow | undefined;
  fieldsById: Map<string, FieldSummary>;
  expand: (index: number, record: RecordRow) => void;
  saveCell: (change: CellChange) => void;
  edit: (index: number, field: FieldSummary, startText: string) => void;
  toggle: (record: RecordRow, fieldId: string) => void;
  openAttachments: (recordId: string, fieldId: string) => void;
  addRowAtEnd: (fieldId: string | null) => void;
};

export function handleGridKeyDown(e: React.KeyboardEvent, g: GridKeyboardContext) {
  const { cursor, editing, rangeEnd, lastRow, popped } = g.selection;
  const target = e.target as HTMLElement;
  if (!cursor || editing || (target !== g.scrollRef.current && !target.hasAttribute('data-cell'))) return;
  const toEdge = e.ctrlKey || e.metaKey; // Ctrl+arrow: to the first / last row or column
  const dir = e.key === 'Tab' ? (e.shiftKey ? 'left' : 'right') : ARROWS[e.key];
  // Lesson 39: Shift+arrows grow the range from its moving corner (Ctrl+Shift: to the edge). Never into the left
  // block: there it stops at the first column.
  if (dir && e.key !== 'Tab' && e.shiftKey) {
    e.preventDefault();
    if (!cursor.fieldId || cursor.index === POPPED) return; // ours: no range from a "Row filtered" row
    const next = g.selection.step(rangeEnd ?? cursor, dir, toEdge);
    g.selection.extendTo(next.fieldId === null ? { ...next, fieldId: g.navColumns[1] } : next);
    return;
  }
  if (dir) {
    e.preventDefault();
    if (dir === 'down' && !toEdge && cursor.index !== POPPED && cursor.index === lastRow) {
      g.selection.setLastRowHint(cursor.fieldId !== null); // already on the last row: the hint instead of a move
      return;
    }
    g.selection.moveTo(g.selection.step(cursor, dir, toEdge && e.key !== 'Tab'));
    return;
  }
  if (e.key === 'Escape') {
    g.selection.moveTo(null); // airtable.com: Esc lets go of the cell, and of the range
    return;
  }
  // Shift+Enter on the last row: a new empty row at the end, selected in the same column, its editor open
  // (airtable.com inserts below ANY row; inserting in the middle comes with "Insert record below", ours)
  if (e.key === 'Enter' && e.shiftKey) {
    e.preventDefault();
    if (cursor.index !== POPPED && cursor.index === lastRow) g.addRowAtEnd(cursor.fieldId);
    return;
  }
  const record = cursor.index === POPPED ? popped?.record : g.recordAt(cursor.index); // lesson 47c
  const field = cursor.fieldId ? g.fieldsById.get(cursor.fieldId) : undefined;
  // Lesson 50: Space opens the expanded record (measured, lesson 38), also from the left block; on a checkbox
  // cell it still ticks (ours). Never the browser's own Space scroll.
  if (e.key === ' ') {
    e.preventDefault();
    if (record && field?.type !== 'checkbox') {
      g.expand(cursor.index, record);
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
    if (record.cells[field.id] != null) g.saveCell({ recordId: record.id, fieldId: field.id, value: null });
    return;
  }
  if (POPUP_EDITORS.has(field.type)) {
    // Enter opens the list / the calendar; a typed letter opens it with that letter as the search or the start of
    // the date (ours: not captured from a closed cell)
    if (e.key === 'Enter' || printable) {
      e.preventDefault();
      g.edit(cursor.index, field, e.key === 'Enter' ? '' : e.key);
    }
  } else if (field.type === 'multipleAttachments') {
    // lesson 44b (ours): Enter opens the upload window, like the 📎
    if (e.key === 'Enter') {
      e.preventDefault();
      g.openAttachments(record.id, field.id);
    }
  } else if (field.type === 'checkbox') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      g.toggle(record, field.id);
    }
  } else if (TEXT_EDITABLE.has(field.type)) {
    const text = cellText(record.cells[field.id]);
    if (e.key === 'Enter') {
      e.preventDefault();
      g.edit(cursor.index, field, text);
    } else if (printable) {
      // A printable key: the edit starts with it ADDED to the cell's text, as on airtable.com (measured).
      // A number field ignores keys that can't be part of a number.
      e.preventDefault();
      const typed = text + e.key;
      if (fitsTyping(field, typed)) g.edit(cursor.index, field, typed);
    }
  }
}

// Adding records from the grid (split out of Grid.tsx): the + row and the pill's + (lesson 34), Shift+Enter on the last
// row (lesson 38), a group's + row (lesson 48), the record menu's insert / duplicate, and the + row's tooltip.
export function useGridAddRecord({
  tableId,
  recordQuery,
  primaryId,
  fieldsById,
  selection: sel,
  live,
  setScrollTarget,
}: {
  tableId: string;
  recordQuery: RecordQuery;
  primaryId: string | undefined;
  fieldsById: Map<string, FieldSummary>;
  selection: GridCellSelection;
  live: RefObject<{ query: RecordQuery }>;
  setScrollTarget: (target: { index: number }) => void;
}) {
  const addRecord = useAddRecord(tableId, recordQuery);
  // "Adding records…" in the summary bar while the 100k test rows are made (lesson 33)
  const adding = useIsMutating({ mutationKey: generateKey(tableId) }) > 0;
  // The + row's tooltip (fixed, so the scroll box can't cut it off): where it is, or null = hidden
  const [ghostTip, setGhostTip] = useState<{ left: number; top: number } | null>(null);
  const ghostLeftRef = useRef<HTMLSpanElement>(null);

  // Lesson 47c: the API says where the new row is in this view (index), or null = hidden by the filter. Hidden, it
  // becomes the "Row filtered" row at the end (index = total: under the last row). Shared by every way of adding.
  // query: the view when the click happened: if the filter changed before the answer came, nothing is selected.
  // The new row's cell is selected with its editor open (measured, base13 + base31), except for a copy (ours).
  // cells = a group's values (its + row: the new row starts in that group); near = insert above / below, duplicate.
  // after = told the new row's place once it is selected (null = the filter hides it): the record window uses it
  function addRow(
    fieldId: string | null,
    cells?: Record<string, unknown>,
    near?: AddRecordInput['near'],
    after?: (index: number | null) => void,
  ) {
    const query = recordQuery;
    addRecord.mutate(
      { cells, near },
      {
        onSuccess: ({ record, total, index }) => {
          if (live.current.query !== query) return;
          const field = fieldId ? fieldsById.get(fieldId) : undefined;
          if (index === null) {
            sel.setPopped({ record, index: total, query });
            sel.moveTo({ index: POPPED, fieldId });
            setScrollTarget({ index: Math.max(total - 1, 0) }); // the last row in view: the new one is just under
          } else {
            sel.moveTo({ index, fieldId });
            setScrollTarget({ index });
          }
          if (field && opensEditor(field) && !near?.duplicate) sel.setEditing({ startText: '' });
          after?.(index);
        },
      },
    );
  }
  // The + row / the pill's +: a new row, its primary cell selected with the editor open
  function add() {
    setGhostTip(null);
    addRow(primaryId ?? null);
  }
  // airtable.com shows one tooltip per half of the + row: at that half's left edge, 5px under the row
  // (the right half starts where the frozen part ends). Ours: above the row when there's no room below.
  function showGhostTip(half: 'left' | 'right') {
    const r = ghostLeftRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = r.bottom + 5;
    setGhostTip({ left: half === 'left' ? r.left : r.right, top: below + 26 > window.innerHeight ? r.top - 31 : below });
  }

  return { adding, addRow, add, ghostTip, hideGhostTip: () => setGhostTip(null), ghostLeftRef, showGhostTip };
}

// Lesson 37b: like a column's width, but for the header row. While dragging, `draft` holds the height (drawn at
// once); the drop saves it per view and the draft is dropped once the save is settled (the cache has it by then).
export function useGridHeaderHeightResize(viewId: string) {
  const saved = useHeaderHeight(viewId);
  const resizeHeader = useResizeHeader(viewId);
  const [draft, setDraft] = useState<number | null>(null);

  function startHeaderResize(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault(); // no text selection, no focus change
    const startY = e.clientY;
    let height = saved;
    const move = (ev: PointerEvent) => {
      height = Math.round(Math.min(MAX_HEADER_HEIGHT, Math.max(MIN_HEADER_HEIGHT, saved + ev.clientY - startY)));
      setDraft(height);
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      if (height !== saved) resizeHeader.mutate(height, { onSettled: () => setDraft(null) });
      else setDraft(null);
    };
    setDraft(saved);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  return { headHeight: draft ?? saved, resizingHeader: draft !== null, startHeaderResize };
}
