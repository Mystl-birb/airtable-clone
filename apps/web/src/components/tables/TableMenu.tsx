'use client';

import { Fragment, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

type Item = { icon: IconName; label: string };

// The groups between dividers, in airtable.com's order. Rename table (29a), Duplicate table and Delete table (29b)
// work; the rest stay decorative (they only close the menu).
const GROUPS: Item[][] = [
  [
    { icon: 'PencilSimple', label: 'Rename table' },
    { icon: 'EyeSlash', label: 'Hide table' },
    { icon: 'FadersHorizontal', label: 'Manage fields' },
    { icon: 'Copy', label: 'Duplicate table' },
  ],
  [{ icon: 'Gantt', label: 'Configure date dependencies' }],
  [
    { icon: 'Info', label: 'Edit table description' },
    { icon: 'Lock', label: 'Edit table permissions' },
  ],
  [
    { icon: 'X', label: 'Clear data' },
    { icon: 'Trash', label: 'Delete table' },
  ],
];

// The active tab's ⌄ menu (airtable.com: role=menu, 330 wide, padding 12, 8px under the ⌄, left edges lined up).
// Focus stays on ⌄ when it opens; ↓ / ↑ move into the items, Esc closes and focuses ⌄ (usePopup).
// Same look as the base ⋯ menu (lesson 22), so it reuses .base-menu classes plus a wider .table-menu.
export function TableMenu({
  onDelete,
  onGenerate,
  at,
  anchorRef,
  onlyTable,
  onClose,
  onRename,
  onDuplicate,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onlyTable: boolean; // the last table can't be deleted: Airtable shows Delete table at half opacity
  onClose: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onGenerate: () => void;
}) {
  // What each working item does after the menu closes; every other label does nothing more
  const actions: Record<string, () => void> = {
    'Rename table': onRename,
    'Duplicate table': onDuplicate,
    'Delete table': onDelete,
  };

  const menuRef = useRef<HTMLUListElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  return createPortal(
    <ul
      ref={menuRef}
      className="base-menu table-menu"
      role="menu"
      aria-label="Table actions"
      style={{ top: at.top, left: at.left }}
    >
      <li role="none">
        {/* Import data opens a submenu on airtable.com (CSV etc.): lesson 33 */}
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="base-menu__item"
          aria-haspopup="true"
          onClick={onClose}
        >
          <AppIcon name="ArrowCircleUp" size={16} />
          <span className="table-menu__label">Import data</span>
          <AppIcon name="ChevronRight" size={16} className="table-menu__more" />
        </button>
      </li>
      <li role="none">
        {/* OURS, not on airtable.com (lesson 33): the tutor's high-load test, 100k fake rows in one request */}
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="base-menu__item"
          onClick={() => {
            onClose();
            onGenerate();
          }}
        >
          <AppIcon name="RowsPlusBottom" size={16} />
          <span className="table-menu__label">Add 100,000 test rows</span>
        </button>
      </li>
      {GROUPS.map((group, g) => (
        <Fragment key={g}>
          <li className="base-menu__divider" role="separator" />
          {group.map((item) => {
            const disabled = item.label === 'Delete table' && onlyTable;
            return (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="base-menu__item"
                  aria-disabled={disabled || undefined}
                  onClick={() => {
                    if (disabled) return; // the last table: nothing happens, the menu stays open
                    onClose();
                    actions[item.label]?.();
                  }}
                >
                  <AppIcon name={item.icon} size={16} />
                  <span className="table-menu__label">{item.label}</span>
                </button>
              </li>
            );
          })}
        </Fragment>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}