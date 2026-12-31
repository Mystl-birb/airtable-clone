'use client';

import { useRef, useState } from 'react';
import type { BaseSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { BaseMenu } from './BaseMenu';
import { BaseDeletePopover } from './BaseDeletePopover';

type Position = { top: number; left: number };

// The ⋯ "More actions" button + its menu + the delete popover. Used by the grid card and the list row
// (only the CSS class differs). Two boxes, two pieces of state: null = closed, a position = open there.
export function BaseMoreButton({
  base,
  className,
  onRename,
  onDelete,
}: {
  base: BaseSummary;
  className: string;
  onRename: () => void;
  onDelete: (id: string) => void;
}) {
  const [menuAt, setMenuAt] = useState<Position | null>(null);
  const [confirmAt, setConfirmAt] = useState<Position | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function closeAll() {
    setMenuAt(null);
    setConfirmAt(null);
  }

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    if (menuAt) {
      closeAll();
      return;
    }
    // Measured on airtable.com: the menu's left edge = the button's, its top = 8px under the button
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAt({ top: r.bottom + 8, left: r.left });
  }

  // Measured on airtable.com (grid card): the popover's left edge = where the name starts, its top = 2px under ⋯.
  // The list row was not measured: same rule with the row's name cell.
  function openConfirm() {
    const button = buttonRef.current;
    if (!button) return;
    const nameBox = button.closest('.base-card__name-row, .base-row__name') ?? button;
    setConfirmAt({ top: button.getBoundingClientRect().bottom + 2, left: nameBox.getBoundingClientRect().left });
  }

  // Esc / Cancel / click outside: only the popover closes; focus goes back to ⋯ (the menu is still open, ↓ works).
  // airtable.com drops the focus on the page instead (our choice, for keyboard users).
  function cancelConfirm() {
    setConfirmAt(null);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={menuAt !== null}
        onClick={toggle}
      >
        <AppIcon name="Overflow" size={16} />
      </button>
      {menuAt && (
        <BaseMenu
          at={menuAt}
          anchorRef={buttonRef}
          paused={confirmAt !== null}
          onClose={closeAll}
          onRename={onRename}
          onDelete={openConfirm}
        />
      )}
      {confirmAt && (
        <BaseDeletePopover
          title={`Are you sure you want to delete ${base.name}?`}
          note="Recently deleted apps can be restored from trash."
          at={confirmAt}
          onCancel={cancelConfirm}
          onConfirm={() => {
            closeAll();
            onDelete(base.id);
          }}
        />
      )}
    </>
  );
}