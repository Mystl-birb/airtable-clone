import { useEffect, type RefObject } from 'react';

// What every small popup under the table bar shares (lesson 29): the ⌄ table menu, "+ Add or import",
// the all-tables list and the table name popover. BaseMenu (lesson 22) does the same things inside itself;
// here they live in one hook so four components don't repeat them.
// - Esc closes and puts focus back on the button that opened it (anchorRef).
// - A pointer press outside closes (a press on the anchor is ignored: the anchor toggles the popup itself).
// - A scroll outside closes (the popup is position: fixed and would float away). Scrolling INSIDE it (a long
//   table list) is fine.
// - Menus only (itemSelector given): ↓ / ↑ move focus over the items and wrap around, Tab closes.
export function usePopup({
  popupRef,
  anchorRef,
  onClose,
  itemSelector,
}: {
  popupRef: RefObject<HTMLElement | null>;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  itemSelector?: string;
}) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        // Lesson 41: already handled inside the popup (a dropdown in the field form closed itself): stay open
        if (e.defaultPrevented) return;
        e.preventDefault();
        onClose();
        anchorRef.current?.focus();
        return;
      }
      if (!itemSelector) return;
      if (e.key === 'Tab') {
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); // arrows would scroll the page
      const list = Array.from(popupRef.current?.querySelectorAll<HTMLElement>(itemSelector) ?? []);
      const i = list.indexOf(document.activeElement as HTMLElement); // -1 while focus is outside the items
      const next = e.key === 'ArrowDown' ? (i + 1) % list.length : i <= 0 ? list.length - 1 : i - 1;
      list[next]?.focus();
    }
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (popupRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    }
    function onScroll(e: Event) {
      if (popupRef.current?.contains(e.target as Node)) return;
      onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true); // true = capture: also hears scrolls inside other boxes
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [popupRef, anchorRef, onClose, itemSelector]);
}