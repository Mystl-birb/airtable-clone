'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';

// The items between Rename and Delete: decorative (they only close the menu)
const DECORATIVE: { icon: IconName; label: string }[] = [
  { icon: 'Copy', label: 'Duplicate' },
  { icon: 'ArrowRight', label: 'Move' },
  { icon: 'UsersThree', label: 'Go to workspace' },
  { icon: 'PaintBrushHousehold', label: 'Customize appearance' },
];

// airtable.com's base ⋯ menu. A fixed box 8px under the ⋯ button (position comes from BaseMoreButton).
// Like Airtable, focus stays on ⋯ when it opens; ↓ / ↑ move into the items. Esc closes and puts focus back on ⋯.
// A click outside, Tab or any scroll closes it (our choice for scroll/Tab: the box is fixed, it would float away).
// Delete opens the confirm popover and the menu stays open behind it (airtable.com). While the popover is open
// (`paused`) the menu ignores keys and clicks, so Esc / a click outside close only the popover; scrolling still
// closes both.
export function BaseMenu({
  at,
  anchorRef,
  paused,
  onClose,
  onRename,
  onDelete,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLButtonElement | null>;
  paused: boolean;
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function items() {
      return Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (paused) return; // the popover handles the keys
      if (e.key === 'Escape') {
        onClose();
        anchorRef.current?.focus();
        return;
      }
      if (e.key === 'Tab') {
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); // arrows would scroll the page
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLButtonElement); // -1 while focus is still on ⋯
      const next = e.key === 'ArrowDown' ? (i + 1) % list.length : i <= 0 ? list.length - 1 : i - 1;
      list[next]?.focus();
    }
    function onPointerDown(e: PointerEvent) {
      if (paused) return; // a click outside closes only the popover
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return; // ⋯ toggles itself
      onClose();
    }
    function onScroll() {
      onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true); // true = capture: also hears scrolls inside the main area
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [paused, onClose, anchorRef]);

  // Portal: the list row clips its content (overflow hidden), so the menu is drawn at the top of .app instead
  return createPortal(
    <ul ref={menuRef} className="base-menu" role="menu" aria-label="Base actions" style={{ top: at.top, left: at.left }}>
      <li role="none">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="base-menu__item"
          onClick={() => {
            onClose();
            onRename();
          }}
        >
          <AppIcon name="PencilSimple" size={16} />
          <span>Rename</span>
        </button>
      </li>
      {DECORATIVE.map((item) => (
        <li key={item.label} role="none">
          <button type="button" role="menuitem" tabIndex={-1} className="base-menu__item" onClick={onClose}>
            <AppIcon name={item.icon} size={16} />
            <span>{item.label}</span>
          </button>
        </li>
      ))}
      <li className="base-menu__divider" role="separator" />
      <li role="none">
        {/* Not onClose: the menu stays open behind the confirm popover */}
        <button type="button" role="menuitem" tabIndex={-1} className="base-menu__item" onClick={onDelete}>
          <AppIcon name="Trash" size={16} />
          <span>Delete</span>
        </button>
      </li>
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}