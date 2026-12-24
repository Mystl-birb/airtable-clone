'use client';

import { useRef, useState } from 'react';
import { AppIcon } from './AppIcon';
import { BaseMenu } from './BaseMenu';

// The ⋯ "More actions" button + its menu. Used by the grid card and the list row (only the CSS class differs).
export function BaseMoreButton({ className, onRename }: { className: string; onRename: () => void }) {
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null); // null = closed
  const buttonRef = useRef<HTMLButtonElement>(null);

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    if (menuAt) {
      setMenuAt(null);
      return;
    }
    // Measured on airtable.com: the menu's left edge = the button's, its top = 8px under the button
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAt({ top: r.bottom + 8, left: r.left });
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
        <BaseMenu at={menuAt} anchorRef={buttonRef} onClose={() => setMenuAt(null)} onRename={onRename} />
      )}
    </>
  );
}