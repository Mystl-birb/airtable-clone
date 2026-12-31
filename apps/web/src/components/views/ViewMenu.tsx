'use client';

import { Fragment, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

type Item = { icon: IconName; label: string };

// Header menu ("Grid view ⌄"), after "Collaborative view", in airtable.com's order. Rename, Duplicate and Delete
// work (lesson 30b); the rest are decorative (they only close the menu).
const HEAD_GROUPS: Item[][] = [
  [
    { icon: 'PencilSimple', label: 'Rename view' },
    { icon: 'Info', label: 'Edit view description' },
  ],
  [{ icon: 'Copy', label: 'Duplicate view' }],
  [
    { icon: 'ArrowCircleDown', label: 'Download CSV' },
    { icon: 'Printer', label: 'Print view' },
    { icon: 'Trash', label: 'Delete view' },
  ],
];

// Row menu (the ⋯ on a sidebar row): a shorter menu (seen by the user on airtable.com). "Add to ‘My favorites’"
// is decorative: there is no favorites list yet.
const ROW_GROUPS: Item[][] = [
  [{ icon: 'Star', label: 'Add to ‘My favorites’' }],
  [
    { icon: 'PencilSimple', label: 'Rename view' },
    { icon: 'Copy', label: 'Duplicate view' },
    { icon: 'Trash', label: 'Delete view' },
  ],
];

// The view's menu, two variants:
// - head: "Grid view ⌄" in the view header. airtable.com: role=menu, 352 wide, padding 12, 8px under the button,
//   left edges lined up; the base ⋯ menu's look (lesson 22) plus a first, taller row with a grey second line.
// - row: the ⋯ on a sidebar row. 280 wide (from the user's screenshot), only 4 items.
// The last view can't be deleted: "Delete view" is red at half opacity and does nothing. Duplicate and Delete ask
// nothing (like airtable.com).
export function ViewMenu({
  variant,
  at,
  anchorRef,
  onlyView,
  onClose,
  onRename,
  onDuplicate,
  onDelete,
}: {
  variant: 'head' | 'row';
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onlyView: boolean;
  onClose: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  // What each working item does after the menu closes; every other label does nothing more
  const actions: Record<string, () => void> = {
    'Rename view': onRename,
    'Duplicate view': onDuplicate,
    'Delete view': onDelete,
  };

  const menuRef = useRef<HTMLUListElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  return createPortal(
    <ul
      ref={menuRef}
      className={`base-menu view-menu${variant === 'row' ? ' view-menu--row' : ''}`}
      role="menu"
      aria-label="View actions"
      style={{ top: at.top, left: at.left }}
    >
      {variant === 'head' && (
        <li role="none">
          {/* Who may change the view: a submenu on airtable.com (not built) */}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="base-menu__item view-menu__access"
            aria-haspopup="true"
            onClick={onClose}
          >
            <span className="view-menu__access-row">
              <AppIcon name="UsersThree" size={16} />
              <span className="table-menu__label">Collaborative view</span>
              <AppIcon name="ChevronDown" size={16} className="view-menu__more" />
            </span>
            <span className="view-menu__note">Editors and up can edit the view configuration</span>
          </button>
        </li>
      )}
      {(variant === 'head' ? HEAD_GROUPS : ROW_GROUPS).map((group, g) => (
        <Fragment key={g}>
          {/* head: a divider after the Collaborative view row too; row: only between the groups */}
          {(variant === 'head' || g > 0) && (
            <li className="base-menu__divider view-menu__divider" role="separator" />
          )}
          {group.map((item) => {
            const isDelete = item.label === 'Delete view';
            const disabled = isDelete && onlyView;
            return (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`base-menu__item${isDelete ? ' view-menu__delete' : ''}`}
                  aria-disabled={disabled || undefined}
                  onClick={() => {
                    if (disabled) return; // the last view: nothing happens, the menu stays open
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