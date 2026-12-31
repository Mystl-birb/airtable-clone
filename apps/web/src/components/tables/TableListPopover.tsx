'use client';

import { useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { TableSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

// "Search all tables" ⌄ (or Ctrl+J): every table of the base with a "Find a table" filter on top.
// airtable.com: a 458px popover 8px under the ⌄, the input focused; typing filters the list; ✓ marks the open table.
// The input keeps focus the whole time: ↓ / ↑ move a grey highlight over the rows (a "combobox" + "listbox":
// aria-activedescendant tells screen readers which row is highlighted) and Enter opens that table.
// The highlighted row shows Hide table + a drag handle: decorative here (hiding and reordering are not built).
// "Add table" at the bottom adds a table like Start from scratch (ours: on airtable.com it opens a
// submenu).
export function TableListPopover({
  at,
  anchorRef,
  baseId,
  tables,
  activeId,
  onClose,
  onAddTable,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  baseId: string;
  tables: TableSummary[];
  activeId: string | undefined;
  onClose: () => void;
  onAddTable: () => void;
}) {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  usePopup({ popupRef: boxRef, anchorRef, onClose });

  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const shown = words ? tables.filter((t) => t.name.toLowerCase().includes(words)) : tables;

  // The highlighted row's table id. It starts on the open table, like airtable.com. If typing hides it,
  // the first row that is still shown takes over (computed, not stored: nothing to keep in sync).
  const [highlightId, setHighlightId] = useState(activeId);
  const highlighted = shown.find((t) => t.id === highlightId) ?? shown[0];

  const listId = useId();
  const optionId = (id: string) => `${listId}-${id}`; // useId makes ids unique even with two popovers open

  function open(table: TableSummary) {
    onClose();
    router.push(`/base/${baseId}/${table.id}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && highlighted) {
      e.preventDefault();
      open(highlighted);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); // the caret would jump to the start / end of the text
    if (shown.length === 0) return;
    const i = highlighted ? shown.indexOf(highlighted) : -1;
    const next = e.key === 'ArrowDown' ? (i + 1) % shown.length : i <= 0 ? shown.length - 1 : i - 1;
    setHighlightId(shown[next].id);
    document.getElementById(optionId(shown[next].id))?.scrollIntoView({ block: 'nearest' });
  }

  return createPortal(
    <div
      ref={boxRef}
      className="table-list"
      role="dialog"
      aria-label="All tables"
      style={{ top: at.top, left: at.left }}
    >
      <div className="table-list__search">
        <AppIcon name="MagnifyingGlass" size={16} className="table-list__glass" />
        <input
          className="table-list__input"
          role="combobox"
          aria-label="Find a table"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={highlighted ? optionId(highlighted.id) : undefined}
          placeholder="Find a table"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul id={listId} className="table-list__options" role="listbox" aria-label="Find a table">
        {shown.map((t) => {
          const isHighlighted = t === highlighted;
          return (
            <li
              key={t.id}
              id={optionId(t.id)}
              role="option"
              aria-selected={isHighlighted}
              className="table-list__option"
              onMouseEnter={() => setHighlightId(t.id)}
            >
              <Link href={`/base/${baseId}/${t.id}`} className="table-list__link" tabIndex={-1} onClick={onClose}>
                <span className="table-list__check">{t.id === activeId && <AppIcon name="Check" size={16} />}</span>
                <span className="table-list__name">{t.name}</span>
              </Link>
              {isHighlighted && (
                <>
                  <button type="button" className="table-list__hide" aria-label="Hide table" tabIndex={-1}>
                    <AppIcon name="EyeSlash" size={16} />
                  </button>
                  <span className="table-list__drag" aria-hidden="true">
                    <AppIcon name="DotsSixVertical" size={16} />
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="table-list__divider" />
      <button
        type="button"
        className="table-list__add"
        onClick={() => {
          onClose();
          onAddTable();
        }}
      >
        <AppIcon name="Plus" size={16} />
        <span className="table-list__add-label">Add table</span>
        <AppIcon name="ChevronRight" size={16} />
      </button>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}