'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TableSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';
import { useRenameTable } from '@/lib/tables/useRenameTable';

// The name popover under a tab: opens after Start from scratch, from ⌄ → Rename table, and on a double-click
// on a tab (airtable.com, measured: 331 wide, padding 16, radius 3, a 2px grey ring; the input is focused with
// all its text selected). Save / Enter saves, Cancel / Esc closes without saving. A click outside also closes
// without saving (ours: not tested on airtable.com).
// "What should each record be called?" + the Record dropdown and the examples are decorative.
export function TableNamePopover({
  baseId,
  table,
  onClose,
}: {
  baseId: string;
  table: TableSummary;
  onClose: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const tabRef = useRef<HTMLElement | null>(null); // the tab: Esc puts focus back on its link
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const rename = useRenameTable(baseId);
  usePopup({ popupRef: boxRef, anchorRef: tabRef, onClose });

  // Find the tab after it is on screen (after Start from scratch it appears in the same render as this popover).
  // useLayoutEffect runs before the browser paints, so the popover never flashes in the wrong place.
  // Position from airtable.com (one capture): 8px under the tab bar, 74px left of the tab's left edge;
  // never closer than 8px to the rail (64 = 56px rail + 8, ours).
  useLayoutEffect(() => {
    const tab = document.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(table.id)}"]`);
    tabRef.current = tab?.querySelector('a') ?? null;
    if (tab) {
      const r = tab.getBoundingClientRect();
      setAt({ top: r.bottom + 8, left: Math.max(r.left - 74, 64) });
    }
  }, [table.id]);

  function save() {
    const name = inputRef.current?.value.trim() ?? '';
    if (name && name !== table.name) rename.mutate({ id: table.id, name }); // empty or unchanged: nothing to send
    onClose();
  }

  if (!at) return null;

  return createPortal(
    <div
      ref={boxRef}
      className="table-name"
      role="dialog"
      aria-labelledby="table-name-title"
      style={{ top: at.top, left: at.left }}
    >
      <h2 id="table-name-title" className="visually-hidden">
        Rename table
      </h2>
      <input
        ref={inputRef}
        className="table-name__input"
        aria-label="Table name editor"
        defaultValue={table.name}
        autoFocus // focused as soon as it appears...
        onFocus={(e) => e.currentTarget.select()} // ...with all the text selected, ready to type over
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        }}
      />
      <div className="table-name__row">
        <span className="table-name__question">What should each record be called?</span>
        <a href="#" className="table-name__help" aria-label="Learn more about record names">
          <AppIcon name="Question" size={16} />
        </a>
      </div>
      <div className="table-name__record" role="combobox" aria-expanded="false" aria-label="Record name" tabIndex={0}>
        <span className="table-name__record-text">Record</span>
        <AppIcon name="ChevronDown" size={16} />
      </div>
      <div className="table-name__examples">
        <span className="table-name__examples-label">Examples:</span>
        <span className="table-name__example">
          <AppIcon name="Plus" size={16} />
          Add record
        </span>
        <span className="table-name__example">
          <AppIcon name="EnvelopeSimple" size={16} />
          Send records
        </span>
      </div>
      <div className="table-name__buttons">
        <button type="button" className="table-name__cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="table-name__save" onClick={save}>
          Save
        </button>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}