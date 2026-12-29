'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary, FieldType } from '@airtable/contract';
import { AppIcon, type IconName } from './AppIcon';
import { usePopup } from '@/lib/usePopup';

// What an item does. Items without an action are decorative for now (they only close the menu): Sort /
// Filter / Group have their own lessons, the others are features we don't build.
type Action = 'edit' | 'delete' | 'copyId' | 'copyUrl' | 'hide';
type Item = { icon: IconName; label: React.ReactNode; key: string; action?: Action; disabled?: boolean; danger?: boolean };

// The sort pair in the menu, by type. Measured: a date-like field "Earliest → Latest" / "Latest → Earliest", a text
// field "A → Z" / "Z → A". Not measured (ours, from airtable.com's sort menu): numbers "1 → 9", a single select
// "First → Last" (option order), a checkbox "☐ → ☑".
function sortLabels(type: FieldType): [string, string] {
  if (type === 'date' || type === 'createdTime') return ['Earliest → Latest', 'Latest → Earliest'];
  if (type === 'number') return ['1 → 9', '9 → 1'];
  if (type === 'singleSelect' || type === 'multipleSelects') return ['First → Last', 'Last → First'];
  if (type === 'checkbox') return ['☐ → ☑', '☑ → ☐'];
  return ['A → Z', 'Z → A'];
}

// airtable.com's column menu (right-click a header, or its ⌄), its groups between dividers in order (lesson 44
// capture, scratchpad base23/ w008 + w162). The primary field adds "Change primary field" and greys out Insert left,
// Hide field and Delete field (opacity .5). The "Recommending field agents…" row under Edit field is left out: it
// is a loading animation for AI suggestions (ours).
function groups(field: FieldSummary): Item[][] {
  const primary = field.isPrimary;
  const [up, down] = sortLabels(field.type);
  const sort = (key: string, text: string, icon: IconName): Item => ({
    key,
    icon,
    label: (
      <span className="field-menu__sort">
        Sort <span>{text}</span>
      </span>
    ),
  });
  return [
    // an AI field can't be edited here (ours: its form isn't built)
    [{ key: 'edit', icon: 'PencilSimple', label: 'Edit field', action: 'edit', disabled: field.type === 'aiText' }],
    [
      { key: 'duplicate', icon: 'Copy', label: 'Duplicate field' },
      { key: 'left', icon: 'ArrowLeft', label: 'Insert left', disabled: primary },
      { key: 'right', icon: 'ArrowRight', label: 'Insert right' },
      ...(primary ? [{ key: 'primary', icon: 'ArrowLineLeft' as const, label: 'Change primary field' }] : []),
    ],
    [
      { key: 'url', icon: 'Link', label: 'Copy field URL', action: 'copyUrl' },
      { key: 'id', icon: 'ClipboardText', label: 'Copy field ID', action: 'copyId' },
      { key: 'description', icon: 'Info', label: 'Edit field description' },
      { key: 'permissions', icon: 'Lock', label: 'Edit field permissions', disabled: true }, // greyed on airtable.com
    ],
    [sort('sortUp', up, 'SortAscending'), sort('sortDown', down, 'SortDescending')],
    [
      { key: 'filter', icon: 'FunnelSimple', label: 'Filter by this field' },
      { key: 'group', icon: 'Group', label: 'Group by this field' },
      { key: 'dependencies', icon: 'FadersHorizontal', label: 'Show dependencies' },
    ],
    [
      { key: 'hide', icon: 'EyeSlash', label: 'Hide field', action: 'hide', disabled: primary }, // lesson 45
      { key: 'delete', icon: 'Trash', label: 'Delete field', action: 'delete', disabled: primary, danger: true },
    ],
  ];
}

// Measured: a 400-wide menu (padding 12, radius 6, the high shadow), its left edge on the header cell's left edge,
// its top on the header's bottom edge, wherever the header was clicked. Items 34 tall (padding 8, radius 3, icon 16
// + 12, 13px/18). "Delete field": red text rgb(177,15,65). The header stays grey while its menu is open.
// Ours: the first item has the focus (like the record menu), and the menu moves up if it would go past the bottom.
export function FieldMenu({
  field,
  anchorRef,
  onClose,
  onEdit,
  onDelete,
  onHide,
}: {
  field: FieldSummary;
  anchorRef: RefObject<HTMLElement | null>; // the header cell: the menu hangs under it, Esc gives it the focus back
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onHide: () => void;
}) {
  const menuRef = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]:not([aria-disabled="true"])' });

  // Two steps before the first paint: place it under the header, then (once it has a height) move it up if needed
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r) return;
    const height = menuRef.current?.offsetHeight ?? 0;
    const top = Math.max(8, Math.min(r.bottom, window.innerHeight - 8 - height));
    setPos({ left: Math.min(r.left, window.innerWidth - 400 - 8), top });
  }, [anchorRef]);

  useEffect(() => {
    if (pos) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
  }, [pos]);

  function run(item: Item) {
    if (item.disabled) return;
    onClose();
    if (item.action === 'edit') onEdit();
    if (item.action === 'delete') onDelete();
    if (item.action === 'hide') onHide();
    // The clipboard API only works on https or localhost (ours: no "Copied" toast, none was captured)
    if (item.action === 'copyId') void navigator.clipboard?.writeText(field.id);
    if (item.action === 'copyUrl') {
      void navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}?field=${field.id}`);
    }
  }

  return createPortal(
    <ul
      ref={menuRef}
      className="base-menu field-menu"
      role="menu"
      aria-label={`${field.name} field actions`}
      // hidden for the one render before the position is known (it's measured, so it must be in the page)
      style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {groups(field).map((group, g) => (
        <Fragment key={g}>
          {g > 0 && <li className="base-menu__divider" role="separator" />}
          {group.map((item) => (
            <li key={item.key} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={item.disabled || undefined}
                className={item.danger ? 'base-menu__item field-menu__delete' : 'base-menu__item'}
                onMouseEnter={(e) => {
                  if (!item.disabled) e.currentTarget.focus();
                }}
                onClick={() => run(item)}
              >
                <AppIcon name={item.icon} size={16} />
                <span className="field-menu__label">{item.label}</span>
              </button>
            </li>
          ))}
        </Fragment>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}