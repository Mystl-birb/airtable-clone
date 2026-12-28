'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { TableSummary } from '@airtable/contract';
import { AppIcon } from './AppIcon';

// "Import your file" (lesson 33c, measured on airtable.com): a 450 dialog, "Where do you want to import into?",
// a dropdown button with "+ Create a new table" chosen, Cancel / Next. The dropdown (a combobox + list) also lists
// the base's tables: importing INTO a table is not built yet, so picking one only closes the list (decorative).
// airtable.com's Cancel closes at once (no "are you sure" at this step).
export function CsvImportTarget({
  tables,
  error,
  onCancel,
  onNext,
}: {
  tables: TableSummary[];
  error: string | null; // the import failed (e.g. the upload expired)
  onCancel: () => void;
  onNext: () => void;
}) {
  const titleId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [listAt, setListAt] = useState<{ top: number; left: number; width: number } | null>(null);

  // The dropdown button has focus when the dialog opens (seen on airtable.com: its blue 2px border)
  useEffect(() => {
    buttonRef.current?.focus();
  }, []);

  // Esc closes the dialog, unless the list is open: then the list handles Esc itself (and closes only itself)
  useEffect(() => {
    if (listAt) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [listAt, onCancel]);

  function closeList() {
    setListAt(null);
    buttonRef.current?.focus();
  }

  return createPortal(
    <>
      <div className="create-dialog__backdrop" onClick={onCancel} />
      <div className="create-dialog__layer">
        <div className="csv-target" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <h2 className="csv-target__title" id={titleId}>
            Import your file
          </h2>
          <p className="csv-target__label">Where do you want to import into?</p>
          <button
            ref={buttonRef}
            type="button"
            className="csv-target__select"
            aria-haspopup="true"
            aria-expanded={listAt !== null}
            onClick={(e) => {
              if (listAt) return closeList();
              const r = e.currentTarget.getBoundingClientRect();
              setListAt({ top: r.bottom + 3.6, left: r.left, width: r.width }); // measured: 3.6px under it, same width
            }}
          >
            <span className="csv-target__choice">
              <AppIcon name="Plus" size={16} />
              Create a new table
            </span>
            <AppIcon name="ChevronDown" size={16} />
          </button>
          {error && <p className="csv-target__error">{error}</p>}

          <div className="csv-target__foot">
            <button type="button" className="csv-target__cancel" onClick={onCancel}>
              <span>Cancel</span>
            </button>
            <button type="button" className="csv-target__next" onClick={onNext}>
              <span>Next</span>
            </button>
          </div>

          <button type="button" className="csv-window__close csv-target__close" aria-label="Close dialog" onClick={onCancel}>
            <AppIcon name="X" size={16} />
          </button>
        </div>
      </div>
      {listAt && <TargetList at={listAt} tables={tables} anchorRef={buttonRef} onClose={closeList} />}
    </>,
    document.querySelector('.app') ?? document.body,
  );
}

// The list under the dropdown button: "Choose a Table" filter box (focused), a line, then the options.
// Typing filters the tables (ours: not tried on airtable.com); ↓/↑ move the highlight, Enter picks, Esc closes.
function TargetList({
  at,
  tables,
  anchorRef,
  onClose,
}: {
  at: { top: number; left: number; width: number };
  tables: TableSummary[];
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0); // 0 = Create a new table, 1.. = the tables shown

  const shown = tables.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  const count = shown.length + 1;

  // A press outside the list (but not on its button, which toggles it) closes it
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (listRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [anchorRef, onClose]);

  // Picking "Create a new table" keeps it (it already is the choice); a table is decorative for now. Both close.
  function pick() {
    onClose();
  }

  return (
    <div
      ref={listRef}
      className="csv-target-list"
      role="dialog"
      aria-label="Choose a table"
      style={{ top: at.top, left: at.left, width: at.width }}
    >
      <input
        autoFocus
        className="csv-target-list__input"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={`${listId}-${active}`}
        placeholder="Choose a Table"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % count : (i - 1 + count) % count));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
      />
      <hr className="csv-target-list__line" />
      <ul className="csv-target-list__options" role="listbox" id={listId} aria-label="Options">
        <li
          id={`${listId}-0`}
          role="option"
          aria-selected={active === 0}
          className="csv-target-list__option csv-target-list__option--new"
          onMouseEnter={() => setActive(0)}
          onClick={pick}
        >
          <AppIcon name="Plus" size={16} />
          Create a new table
        </li>
        {shown.map((t, i) => (
          <li
            key={t.id}
            id={`${listId}-${i + 1}`}
            role="option"
            aria-selected={active === i + 1}
            className="csv-target-list__option"
            onMouseEnter={() => setActive(i + 1)}
            onClick={pick}
          >
            {t.name}
          </li>
        ))}
      </ul>
    </div>
  );
}