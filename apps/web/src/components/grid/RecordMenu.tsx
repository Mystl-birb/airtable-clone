'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

type Item = { icon: IconName; label: string; danger?: boolean }; // danger: the delete item (red label)

// airtable.com's record menu (right-click a cell), its groups between dividers in order (lesson 36 capture).
// Delete record, Insert record above / below, Duplicate record and Expand record (lesson 50) work; the rest are
// decorative (they only close the menu): features we don't build.
const GROUPS: Item[][] = [
  [{ icon: 'Omni', label: 'Ask Omni' }],
  [
    { icon: 'ArrowUp', label: 'Insert record above' },
    { icon: 'ArrowDown', label: 'Insert record below' },
  ],
  [
    { icon: 'Copy', label: 'Duplicate record' },
    { icon: 'PaintBucket', label: 'Apply template' },
    { icon: 'ArrowsOutSimple', label: 'Expand record' },
  ],
  [
    { icon: 'Chat', label: 'Add comment' },
    { icon: 'Link', label: 'Copy cell URL' },
    { icon: 'EnvelopeSimple', label: 'Send record' },
  ],
  [{ icon: 'Trash', label: 'Delete record', danger: true }],
];

// Lesson 51: the List view's record menu (measured, scratchpad base35 w232): no Ask Omni, no Insert above / below.
// Duplicate, Expand and Delete work; the template items, Add comment and the copy items are decorative.
const LIST_GROUPS: Item[][] = [
  [
    { icon: 'Copy', label: 'Duplicate record' },
    { icon: 'FileText', label: 'Create record template' },
    { icon: 'PaintBucket', label: 'Apply template' },
    { icon: 'ArrowsOutSimple', label: 'Expand record' },
  ],
  [
    { icon: 'Chat', label: 'Add comment' },
    { icon: 'Link', label: 'Copy record URL' },
    { icon: 'ClipboardText', label: 'Copy record ID' },
  ],
  [{ icon: 'Trash', label: 'Delete record', danger: true }],
];

// Lesson 39: right-click inside a selection of several records (a range over 2+ rows, or ticked rows) → this
// shorter menu instead (measured: "Ask Omni about 2 records", then the two items, same look). Delete works.
const selectionGroups = (count: number): Item[][] => [
  [{ icon: 'Omni', label: `Ask Omni about ${count.toLocaleString('en-US')} records` }],
  [{ icon: 'EnvelopeSimple', label: 'Send all selected records' }],
  [{ icon: 'Trash', label: 'Delete all selected records', danger: true }],
];

// Measured on airtable.com: role=menu, 240 wide, padding 12, radius 6, elevation-high shadow (the .base-menu look);
// it opens where the mouse was right-clicked, with the first item focused; the focus follows the mouse over the
// items; "Delete record" has a red label (rgb(177,15,65)), its icon stays dark. No confirmation, no toast.
// Ours: moved up / left when it would go past the window's edge.
export function RecordMenu({
  at,
  anchorRef,
  count,
  onClose,
  onDelete,
  onExpand,
  onInsert,
  variant = 'grid',
}: {
  at: { left: number; top: number }; // the mouse position of the right-click
  anchorRef: RefObject<HTMLElement | null>; // the cell: Esc puts the focus back on it
  count?: number; // lesson 39: how many records are selected (undefined = the one right-clicked record)
  onClose: () => void;
  onDelete: () => void; // the record, or every selected record
  onExpand?: () => void; // lesson 50: "Expand record"
  onInsert?: (how: 'above' | 'below' | 'duplicate') => void; // a blank row above / below it, or a copy under it
  variant?: 'grid' | 'list'; // lesson 51: the List view has its own items
}) {
  const groups = count !== undefined ? selectionGroups(count) : variant === 'list' ? LIST_GROUPS : GROUPS;
  const menuRef = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState(at);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  // useLayoutEffect: runs after the menu is in the page but before it is painted, so measuring it and moving it
  // never shows it in the wrong place first. Too low → it opens upward from the mouse; too far right → moved left.
  useLayoutEffect(() => {
    const r = menuRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = at.top + r.height > window.innerHeight - 8 ? Math.max(8, at.top - r.height) : at.top;
    setPos({ left: Math.min(at.left, window.innerWidth - r.width - 8), top });
  }, [at]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, []);

  return createPortal(
    <ul
      ref={menuRef}
      className="base-menu record-menu"
      role="menu"
      aria-label={count === undefined ? 'Record actions' : 'Selected records actions'}
      style={{ top: pos.top, left: pos.left }}
      onContextMenu={(e) => e.preventDefault()} // a right-click on the menu itself doesn't open the browser's menu
    >
      {groups.map((group, g) => (
        <Fragment key={g}>
          {g > 0 && <li className="base-menu__divider" role="separator" />}
          {group.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={item.danger ? 'base-menu__item record-menu__delete' : 'base-menu__item'}
                onMouseEnter={(e) => e.currentTarget.focus()}
                onClick={() => {
                  onClose();
                  if (item.danger) onDelete();
                  else if (item.icon === 'ArrowsOutSimple') onExpand?.(); // lesson 50: Expand record works now
                  else if (item.icon === 'ArrowUp') onInsert?.('above');
                  else if (item.icon === 'ArrowDown') onInsert?.('below');
                  else if (item.icon === 'Copy') onInsert?.('duplicate');
                }}
              >
                <AppIcon name={item.icon} size={16} />
                <span className="table-menu__label record-menu__label">{item.label}</span>
              </button>
            </li>
          ))}
        </Fragment>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}