'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ChoiceList, ChoicePill } from '@/components/fields/Choices';

type MultiField = Extract<FieldSummary, { type: 'multipleSelects' }>;

// The ids in a multiple select cell, in the order they were added (anything else = none)
export function cellChoiceIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

// Lesson 44b: a SELECTED multiple select cell (measured, scratchpad base24/ c313-c317 + w312-w317):
// - the cell shows its options as pills with a × each, then a "+" button (24x22, padding 4, radius 3, grey .05);
//   when they don't fit on one line the cell grows downwards over the rows below (57.3 tall with two lines);
// - "+" (or Enter, a typed letter, a click on the selected cell) opens the "Find an option" list under the cell:
//   its left edge on the cell's, as wide as the cell, NO "None" row, only the options not in the cell yet;
// - picking one adds it to the cell and the list STAYS open (measured); "Add option: <text>" adds a new option to
//   the field and to the cell (the API appends it). × takes one option out. Esc closes the list (ours: not captured).
// The list is a portal in .app for the same reason as SelectCellEditor's: the selected cell has a CSS transform.
export function MultiSelectCell({
  field,
  value,
  open,
  startText,
  onOpen,
  onSave,
  onAddChoice,
  onClose,
}: {
  field: MultiField;
  value: unknown;
  open: boolean; // the list is showing (the grid's "editing" state)
  startText: string;
  onOpen: () => void;
  onSave: (value: string[] | null) => void;
  onAddChoice: (name: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const ids = cellChoiceIds(value);
  // how many options the cell had when the list opened: the typed first letter is the search only until a pick
  const [openedWith, setOpenedWith] = useState<number | null>(null);
  if (open && openedWith === null) setOpenedWith(ids.length); // set while rendering: React re-renders at once
  if (!open && openedWith !== null) setOpenedWith(null);
  const picked = ids
    .map((id) => field.options.choices.find((c) => c.id === id))
    .filter((c) => c !== undefined);

  // The list hangs from the bottom of the (maybe grown) cell: measured again whenever the pills change
  useLayoutEffect(() => {
    if (!open) return;
    const cell = ref.current?.closest('[role="gridcell"]')?.getBoundingClientRect();
    const box = ref.current?.getBoundingClientRect();
    if (cell && box) setPos({ top: box.bottom, left: cell.left, width: cell.width });
  }, [open, ids.length]);

  // An empty list is saved as null: the cell is emptied (a [] cell isn't valid, the schema wants at least one)
  const save = (next: string[]) => onSave(next.length ? next : null);
  const close = () => {
    ref.current?.closest<HTMLElement>('[role="gridcell"]')?.focus({ preventScroll: true });
    onClose();
  };

  return (
    <div
      ref={ref}
      className="multi-editor"
      onClick={() => !open && onOpen()} // a click on the selected cell's pills opens the list
      onBlur={(e) => {
        // like SelectCellEditor: focus moving into the list isn't a blur; Alt+Tab isn't a click elsewhere
        const to = e.relatedTarget as Node | null;
        if (open && !ref.current?.contains(to) && !popRef.current?.contains(to) && document.hasFocus()) onClose();
      }}
    >
      {picked.map((choice) => (
        <ChoicePill key={choice.id} choice={choice} onRemove={() => save(ids.filter((id) => id !== choice.id))} />
      ))}
      <button
        type="button"
        className="multi-editor__add"
        aria-label="Add an option"
        aria-haspopup="listbox"
        aria-expanded={open}
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else onOpen();
        }}
      >
        <AppIcon name="Plus" size={16} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={popRef} className="choice-popover choice-popover--cell" style={pos}>
            <ChoiceList
              key={ids.length} // a fresh list (empty search, focus back in it) after every pick
              noNone
              choices={field.options.choices.filter((c) => !ids.includes(c.id))}
              allChoices={field.options.choices}
              value={null}
              startQuery={ids.length === openedWith ? startText : ''}
              onPick={(id) => id && save([...ids, id])}
              onAdd={onAddChoice}
              onEscape={close}
            />
          </div>,
          document.querySelector('.app') ?? document.body,
        )}
    </div>
  );
}
