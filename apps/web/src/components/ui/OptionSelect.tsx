'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AppIcon } from './AppIcon';

// One choice of the list. hint = the grey text on the right ("1.00" next to "2" in Decimal places).
export type SelectOption<T> = { value: T; label: string; hint?: string };

// Lesson 41: the dropdowns of the field form (Presets, Decimal places, separators, abbreviation), measured on
// airtable.com (scratchpad base20/):
// - the button: 32 high, the full width, the chosen value as "label (hint)", a ⌄ on the right; blue 2px ring
//   inside while its list is open;
// - the list: a box exactly as wide as the button, 4px under it, a "Find..." search on top (focused), a line,
//   then the choices (36 high, the chosen one shaded); typing filters them, "No results" when none match.
// Ours: ↑ / ↓ / Enter in the search (the shaded row moves), the list's 280px cap when the window is small.
// The list stays INSIDE the popup's box in the page (position: fixed puts it on screen under the button), so
// the popup's "click outside closes" doesn't count clicks on it as outside.
export function OptionSelect<T extends string | number>({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: T | null; // null = nothing chosen: the placeholder shows (Presets)
  options: SelectOption<T>[];
  placeholder?: string;
  onChange: (value: T) => void;
}) {
  const labelId = useId(); // the button is read as "label value" ("Decimal places 1 (1.0)") by screen readers
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0); // the shaded row

  const chosen = options.find((o) => o.value === value);
  const q = query.trim().toLowerCase();
  const matches = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  function openList() {
    setQuery('');
    setActive(Math.max(0, options.findIndex((o) => o.value === value))); // starts on the chosen one (measured)
    setOpen(true);
  }
  function close(focusButton: boolean) {
    setOpen(false);
    setPos(null);
    if (focusButton) buttonRef.current?.focus();
  }
  function choose(option: SelectOption<T>) {
    onChange(option.value);
    close(true);
  }

  // Placed under the button before the first paint. The list mounts only once it has its place: a hidden
  // (visibility: hidden) input can't take the focus, and autoFocus runs once, when it mounts.
  useLayoutEffect(() => {
    if (!open) return;
    const r = buttonRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: r.left, width: r.width });
  }, [open]);

  // While open: a press outside the list (and its button) or a scroll outside it closes the list only
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
      setPos(null);
    }
    function onScroll(e: Event) {
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
      setPos(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  function onSearchKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      // preventDefault = "handled": usePopup sees it and leaves the field popup open (only this list closes)
      e.preventDefault();
      close(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = matches.length;
      if (!n) return;
      setActive(e.key === 'ArrowDown' ? (active + 1) % n : active <= 0 ? n - 1 : active - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches[active]) choose(matches[active]);
    }
  }

  return (
    // A div, not a <label>: a click anywhere inside a <label> (the list's rows too) would also click the button
    <div className="option-select">
      <span id={labelId} className="option-select__label">
        {label}
      </span>
      <button
        ref={buttonRef}
        type="button"
        className={open ? 'option-select__button is-open' : 'option-select__button'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${labelId}-value`}
        onClick={() => (open ? close(false) : openList())}
      >
        <span id={`${labelId}-value`} className="option-select__value">
          {chosen ? (chosen.hint ? `${chosen.label} (${chosen.hint})` : chosen.label) : placeholder}
        </span>
        <AppIcon name="ChevronDown" size={16} className="option-select__chevron" />
      </button>
      {open && pos && (
        <div
          ref={panelRef}
          className="option-select__panel"
          role="dialog"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
        >
          <input
            className="option-select__search"
            role="combobox"
            aria-expanded
            aria-label={`Find ${label.toLowerCase()}`}
            placeholder="Find..."
            value={query}
            autoFocus
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKey}
          />
          <hr className="option-select__line" />
          <ul className="option-select__list" role="listbox" aria-label="Options">
            {matches.length ? (
              matches.map((option, i) => (
                <li
                  key={String(option.value)}
                  role="option"
                  aria-selected={option.value === value}
                  className={i === active ? 'option-select__option is-active' : 'option-select__option'}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(option)}
                >
                  <span className="option-select__option-label">{option.label}</span>
                  {option.hint && <span className="option-select__hint">{option.hint}</span>}
                </li>
              ))
            ) : (
              <li className="option-select__none">No results</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}