'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CHOICE_COLORS,
  checkboxColor,
  nextChoiceColor,
  type CHECKBOX_COLORS,
  type CHECKBOX_ICONS,
  type SelectChoice,
} from '@airtable/contract';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';

// Lesson 42: the pieces a single select and a checkbox are drawn with, shared by the grid, its cell editor and the
// "Create field" form.

// An option as a coloured pill (measured: 22 high, padding 0 10, round, 13px/20.8; the colour from its name).
// Lesson 44b: with onRemove it ends with a × that takes the option out (a selected multiple select cell, measured
// in the screenshot w317; its size is from the pixels: 12px icon 4px after the name).
export function ChoicePill({
  choice,
  onRemove,
}: {
  choice: Pick<SelectChoice, 'name' | 'color'>;
  onRemove?: () => void;
}) {
  const [background, white] = CHOICE_COLORS[choice.color];
  return (
    <span
      className="choice-pill"
      title={choice.name}
      style={{ backgroundColor: background, color: white ? 'rgb(255, 255, 255)' : undefined }}
    >
      <span className="choice-pill__name">{choice.name}</span>
      {onRemove && (
        <button
          type="button"
          className="choice-pill__remove"
          aria-label={`Remove ${choice.name}`}
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()} // keep the focus where it is (the cell / the search box)
          onClick={(e) => {
            e.stopPropagation(); // not a click on the cell (that would open the list)
            onRemove();
          }}
        >
          <AppIcon name="X" size={12} />
        </button>
      )}
    </span>
  );
}

// The checkbox icons: airtable.com draws them inline (not captured); these are the matching symbols of its sprite
export const CHECKBOX_ICON_NAMES: Record<(typeof CHECKBOX_ICONS)[number], IconName> = {
  check: 'CheckBold',
  xCheckbox: 'XBold',
  star: 'StarFill',
  heart: 'HeartFill',
  thumbsUp: 'ThumbsUpFill',
  flag: 'FlagFill',
  dot: 'DotBold',
};
export function CheckboxIcon({
  icon,
  color,
  size = 16,
}: {
  icon: (typeof CHECKBOX_ICONS)[number];
  color: (typeof CHECKBOX_COLORS)[number];
  size?: number;
}) {
  return (
    <span className="checkbox-icon" style={{ color: checkboxColor(color) }}>
      <AppIcon name={CHECKBOX_ICON_NAMES[icon]} size={size} />
    </span>
  );
}

type Row = { kind: 'none' } | { kind: 'choice'; choice: SelectChoice } | { kind: 'add'; name: string };

// The "Find an option" list (measured, scratchpad base21/): a search box (32 high), a line, then the options as
// pills, 38 high each. Without a search an empty "None" row comes first (picking it empties the cell) and the
// current option is shaded; while searching, the options whose name contains the text are left, the first one
// shaded with a blue border, and "Add option: <text>" comes last when no option has exactly that name (onAdd given).
// ↑ / ↓ move the shading, Enter picks, Esc calls onEscape (ours: the keys weren't captured).
// A mousedown on a row doesn't take the focus from the search box: closing on blur would come before the click.
export function ChoiceList({
  choices,
  value,
  startQuery = '',
  onPick,
  onAdd,
  onEscape,
  noNone = false,
  allChoices = choices,
}: {
  choices: SelectChoice[];
  value: string | null;
  startQuery?: string;
  onPick: (id: string | null) => void;
  onAdd?: (name: string) => void;
  onEscape: () => void;
  // lesson 44b, a multiple select: no "None" row (measured), and the list shows only the options not picked yet,
  // while "Add option" still checks the names (and the next colour) against ALL the options
  noNone?: boolean;
  allChoices?: SelectChoice[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(startQuery);
  const q = query.trim();
  const rows: Row[] = q
    ? [
        ...choices
          .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
          .map((choice) => ({ kind: 'choice' as const, choice })),
        ...(onAdd && !allChoices.some((c) => c.name === q) ? [{ kind: 'add' as const, name: q }] : []),
      ]
    : [
        ...(noNone ? [] : [{ kind: 'none' as const }]),
        ...choices.map((choice) => ({ kind: 'choice' as const, choice })),
      ];
  const current = q ? 0 : Math.max(0, rows.findIndex((r) => r.kind === 'choice' && r.choice.id === value));
  const [active, setActive] = useState<number | null>(null); // null = the starting row (current)
  const shaded = active ?? current;

  // Focus without scrolling the grid; the caret after a typed first letter
  useEffect(() => {
    const el = inputRef.current;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);

  function pick(row: Row) {
    if (row.kind === 'none') onPick(null);
    else if (row.kind === 'choice') onPick(row.choice.id);
    else onAdd?.(row.name);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = rows.length;
      if (n) setActive(e.key === 'ArrowDown' ? (shaded + 1) % n : shaded <= 0 ? n - 1 : shaded - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (rows[shaded]) pick(rows[shaded]);
    } else if (e.key === 'Escape') {
      e.preventDefault(); // handled: a popup around it (usePopup) stays open
      onEscape();
    }
  }

  return (
    <div className="choice-list">
      <input
        ref={inputRef}
        className="choice-list__search"
        role="combobox"
        aria-expanded
        aria-label="Find an option"
        placeholder="Find an option"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(null);
        }}
        onKeyDown={onKeyDown}
      />
      <hr className="choice-list__line" />
      <ul className={q ? 'choice-list__rows is-searching' : 'choice-list__rows'} role="listbox" aria-label="Options">
        {rows.map((row, i) => (
          <li
            key={row.kind === 'choice' ? row.choice.id : row.kind}
            role="option"
            aria-selected={row.kind === 'choice' ? row.choice.id === value : row.kind === 'none' && value === null}
            aria-label={row.kind === 'none' ? 'None' : undefined}
            className={i === shaded ? 'choice-list__row is-active' : 'choice-list__row'}
            onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(row)}
          >
            {row.kind === 'choice' && <ChoicePill choice={row.choice} />}
            {row.kind === 'add' && (
              <>
                <span className="choice-list__add">Add option:</span>
                <ChoicePill choice={{ name: row.name, color: nextChoiceColor(allChoices) }} />
              </>
            )}
          </li>
        ))}
        {!rows.length && <li className="choice-list__empty">No options found</li>}
      </ul>
    </div>
  );
}