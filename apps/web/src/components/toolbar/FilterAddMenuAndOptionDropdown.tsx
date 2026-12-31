'use client';

// The Filter popup's small menus (split out of FilterPopover.tsx): the "+" menu of a group (Add condition / Add condition
// group) and the dropdown list every box opens (FilterDrop: a "Find…" input + options, arrows / Enter / Esc).
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';

// A press outside the dropdown closes it; on its own button the button does that
function useOutsideClose(ref: RefObject<HTMLElement | null>, anchor: HTMLElement, onClose: (refocus: boolean) => void) {
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      onClose(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [ref, anchor, onClose]);
}

// Lesson 47b: the group's + menu (measured: 174 wide, 8 under the +, items 34). ↑↓ Enter Esc like our other menus
// (ours: the menu takes the keys when it opens).
export function AddMenu({
  at,
  anchor,
  canGroup,
  onPick,
  onClose,
}: {
  at: { left: number; top: number };
  anchor: HTMLElement;
  canGroup: boolean;
  onPick: (what: 'condition' | 'group') => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const items: ('condition' | 'group')[] = canGroup ? ['condition', 'group'] : ['condition'];
  useOutsideClose(ref, anchor, onClose);
  useEffect(() => {
    listRef.current?.focus();
  }, []);

  function pick(what: 'condition' | 'group') {
    onPick(what);
    onClose(true);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : items.length - 1;
      setActive((a) => (a + step) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(items[Math.min(active, items.length - 1)]);
    } else if (e.key === 'Escape') {
      e.preventDefault(); // usePopup then keeps the Filter popup open
      onClose(true);
    }
  }

  return (
    <div ref={ref} className="filter-add" style={{ left: at.left, top: at.top }}>
      <ul ref={listRef} className="filter-add__list" role="menu" tabIndex={-1} onKeyDown={onKeyDown}>
        {items.map((what, i) => (
          <li
            key={what}
            role="menuitem"
            className={`filter-add__item${i === active ? ' is-active' : ''}`}
            onMouseMove={() => setActive(i)}
            onClick={() => pick(what)}
          >
            {what === 'group' ? 'Add condition group' : 'Add condition'}
          </li>
        ))}
      </ul>
    </div>
  );
}

type DropItem = { key: string; text: string; node: ReactNode; picked?: boolean };

// A list under a condition's box (measured: padding 12, r 3, medium shadow, "Find ..." box + line, rows 35).
// Typing filters, ↑↓ move, Enter picks, Esc closes ONLY the list (preventDefault: usePopup then keeps the popup
// open) and puts focus back on its button.
export function FilterDrop({
  at,
  width,
  anchor,
  placeholder,
  items,
  keepOpen = false,
  onPick,
  onClose,
}: {
  at: { left: number; top: number };
  width: number;
  anchor: HTMLElement;
  placeholder?: string; // none = no search box (and / or)
  items: DropItem[];
  keepOpen?: boolean;
  onPick: (key: string) => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((i) => i.text.toLowerCase().includes(q)) : items;
  useOutsideClose(ref, anchor, onClose);

  useEffect(() => {
    if (!placeholder) listRef.current?.focus(); // without a search box the list takes the keys
  }, [placeholder]);

  function pick(key: string) {
    onPick(key);
    if (!keepOpen) onClose(true);
  }

  function onKeyDown(e: KeyboardEvent) {
    const key = e.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      const n = shown.length;
      if (n) setActive((a) => (key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n));
    } else if (key === 'Enter') {
      e.preventDefault();
      const item = shown[Math.min(active, shown.length - 1)];
      if (item) pick(item.key);
    } else if (key === 'Escape') {
      e.preventDefault();
      onClose(true);
    }
  }

  return (
    <div ref={ref} className="filter-drop" style={{ left: at.left, top: at.top, width }} onKeyDown={onKeyDown}>
      {placeholder && (
        <>
          <input
            className="filter-drop__input"
            autoFocus
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
          />
          <hr className="filter-drop__line" />
        </>
      )}
      <ul ref={listRef} className="filter-drop__list" role="listbox" tabIndex={-1}>
        {shown.map((item, i) => (
          <li
            key={item.key}
            role="option"
            aria-selected={i === active}
            className={`filter-drop__option${i === active ? ' is-active' : ''}`}
            onMouseMove={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()} // keep the focus in the search box
            onClick={() => pick(item.key)}
          >
            {item.node}
            {item.picked && <AppIcon name="Check" size={16} className="filter-drop__check" />}
          </li>
        ))}
        {shown.length === 0 && <li className="filter-drop__none">No results</li>}
      </ul>
    </div>
  );
}
