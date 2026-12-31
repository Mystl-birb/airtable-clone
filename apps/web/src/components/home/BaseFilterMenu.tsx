'use client';

import { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';

export type OpenedFilter = 'today' | 'week' | 'month' | 'anytime';

// The four choices in airtable.com's order. `button` is the toolbar text when that choice is active
// (only "Opened anytime" was seen on airtable.com; the others follow the same pattern).
const OPTIONS: { value: OpenedFilter; label: string; button: string }[] = [
  { value: 'today', label: 'Today', button: 'Opened today' },
  { value: 'week', label: 'In the past 7 days', button: 'Opened in the past 7 days' },
  { value: 'month', label: 'In the past 30 days', button: 'Opened in the past 30 days' },
  { value: 'anytime', label: 'Anytime', button: 'Opened anytime' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Does a base opened at `iso` pass the filter? "Today" = the same calendar day on this computer. */
export function matchesFilter(iso: string, filter: OpenedFilter, now: number): boolean {
  const opened = new Date(iso).getTime();
  if (filter === 'anytime') return true;
  if (filter === 'today') return new Date(opened).toDateString() === new Date(now).toDateString();
  return now - opened <= (filter === 'week' ? 7 : 30) * DAY_MS;
}

// "Opened anytime ▾" + its menu. Like airtable.com: the first item is highlighted when it opens, mouse and
// ↑/↓ move the highlight, Enter/click picks, Esc or a click outside closes. The ✓ marks the current choice.
export function BaseFilterMenu({ value, onChange }: { value: OpenedFilter; onChange: (v: OpenedFilter) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0); // index of the highlighted item
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // While open: keep keyboard focus on the highlighted item, and close on a click outside
  useEffect(() => {
    if (!open) return;
    itemRefs.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function choose(next: OpenedFilter) {
    onChange(next);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onMenuKeyDown(e: React.KeyboardEvent) {
    const last = OPTIONS.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => (i === last ? 0 : i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => (i === 0 ? last : i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Escape') {
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
    else return; // Enter/Space are handled by the focused <button>'s click
    e.preventDefault(); // stop the arrows from scrolling the page
  }

  const current = OPTIONS.find((o) => o.value === value) ?? OPTIONS[3];

  return (
    <div className="home__filter-wrap">
      <button
        ref={buttonRef}
        type="button"
        className="home__filter"
        aria-label="Filter items"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setActive(0);
          setOpen((o) => !o);
        }}
      >
        <span>{current.button}</span>
        <AppIcon name="ChevronDown" size={16} />
      </button>

      {open && (
        <ul ref={menuRef} className="filter-menu" role="menu" onKeyDown={onMenuKeyDown}>
          {OPTIONS.map((option, i) => (
            <li key={option.value} role="none">
              <button
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitemcheckbox"
                aria-checked={option.value === value}
                tabIndex={i === active ? 0 : -1}
                className={`filter-menu__item${i === active ? ' is-active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(option.value)}
              >
                <span className="filter-menu__label">{option.label}</span>
                {option.value === value && <AppIcon name="Check" size={16} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}