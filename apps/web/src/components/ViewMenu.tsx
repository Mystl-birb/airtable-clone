'use client';

import { Fragment, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from './AppIcon';
import { usePopup } from '@/lib/usePopup';

type Item = { icon: IconName; label: string };

// After "Collaborative view", in airtable.com's order. All decorative for now (they only close the menu);
// lesson 30b makes Rename, Duplicate and Delete work.
const GROUPS: Item[][] = [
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

// The view's menu: opened by "Grid view ⌄" in the view header and by the ⋯ on a view's row in the sidebar.
// airtable.com: role=menu, 352 wide, padding 12, 8px under the button, left edges lined up. Same look as the
// base ⋯ menu (lesson 22) plus a first, taller row with a grey second line. The last view can't be deleted:
// "Delete view" is red at half opacity and does nothing.
export function ViewMenu({
  at,
  anchorRef,
  onlyView,
  onClose,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onlyView: boolean;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLUListElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  return createPortal(
    <ul
      ref={menuRef}
      className="base-menu view-menu"
      role="menu"
      aria-label="View actions"
      style={{ top: at.top, left: at.left }}
    >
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
      {GROUPS.map((group, g) => (
        <Fragment key={g}>
          <li className="base-menu__divider view-menu__divider" role="separator" />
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