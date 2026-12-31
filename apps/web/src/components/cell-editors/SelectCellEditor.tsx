'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ChoiceList, ChoicePill } from '@/components/fields/Choices';

type SelectField = Extract<FieldSummary, { type: 'singleSelect' }>;

// Lesson 42: a single select cell being edited (measured, scratchpad base21/):
// - the cell shows a ⌄ (and its option: ours, the capture only had empty cells open);
// - under it hangs the "Find an option" list (ChoiceList): its left edge on the cell's, 1px narrower than the cell,
//   white with a 2px grey ring;
// - picking an option (or the empty "None" row) saves it and closes; "Add option: <text>" adds a new option to the
//   field and puts it in the cell (onAddChoice).
// Opened by Enter, a double-click, a click on the already selected cell, or a typed letter (it becomes the search,
// ours: airtable.com's typing wasn't captured from a closed cell). Esc closes without a change; a click elsewhere
// or a scroll of the grid (blur) closes it too, except when the whole window loses focus (Alt+Tab), like CellEditor.
// The list is drawn in .app (a portal), not in the cell: the selected cell is moved with a CSS transform (measured),
// and inside a transformed box position: fixed is measured from that box, so the grid's scroll box would cut it
// off. React still treats the list as part of the cell: its events bubble to the cell's handlers (Grid skips them).
export function SelectCellEditor({
  field,
  value,
  startText,
  onSave,
  onAddChoice,
  onClose,
}: {
  field: SelectField;
  value: unknown;
  startText: string;
  onSave: (value: string | null) => void;
  onAddChoice: (name: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const current = field.options.choices.find((c) => c.id === value) ?? null;

  // The list hangs from the cell's box, measured before the first paint
  useLayoutEffect(() => {
    const cell = ref.current?.closest('[role="gridcell"]')?.getBoundingClientRect();
    if (cell) setPos({ top: cell.bottom, left: cell.left, width: cell.width - 1 });
  }, []);

  function finish(keepFocus: boolean, then?: () => void) {
    if (done.current) return;
    done.current = true;
    then?.();
    if (keepFocus) ref.current?.closest<HTMLElement>('[role="gridcell"]')?.focus({ preventScroll: true });
    onClose();
  }

  return (
    <div
      ref={ref}
      className="select-editor"
      onBlur={(e) => {
        // focus moving inside the editor isn't a blur of it; Alt+Tab isn't a click elsewhere
        const to = e.relatedTarget as Node | null;
        if (!ref.current?.contains(to) && !popRef.current?.contains(to) && document.hasFocus()) finish(false);
      }}
    >
      <div className="select-editor__value" role="combobox" aria-expanded aria-label="Select">
        {current && <ChoicePill choice={current} />}
        <AppIcon name="ChevronDown" size={16} className="select-editor__chevron" />
      </div>
      {pos &&
        createPortal(
          <div ref={popRef} className="choice-popover choice-popover--cell" style={pos}>
            <ChoiceList
              choices={field.options.choices}
              value={current?.id ?? null}
              startQuery={startText}
              onPick={(id) => finish(true, () => id !== (current?.id ?? null) && onSave(id))}
              onAdd={(name) => finish(true, () => onAddChoice(name))}
              onEscape={() => finish(true)}
            />
          </div>,
          document.querySelector('.app') ?? document.body,
        )}
    </div>
  );
}