'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary, SortSpec } from '@airtable/contract';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';
import { FIELD_ICON } from '@/lib/format/fieldIcons';

// Where a popup goes: under its toolbar button, lined up by its right edge (right = px from the window's right
// side) or, for Share, by its left edge.
export type At = { top: number; right?: number; left?: number };

export type RowHeight = 'short' | 'medium' | 'tall' | 'extraTall';

export const ROW_HEIGHTS: { value: RowHeight; label: string; icon: IconName }[] = [
  { value: 'short', label: 'Short', icon: 'RowHeightSmall' },
  { value: 'medium', label: 'Medium', icon: 'RowHeightMedium' },
  { value: 'tall', label: 'Tall', icon: 'RowHeightLarge' },
  { value: 'extraTall', label: 'Extra Tall', icon: 'RowHeightExtraLarge' },
];

// What the 7 toolbar popups share: a fixed white box with radius 3 and the high shadow, drawn into .app (a
// portal) so the view's boxes can't cut it off. usePopup closes it on Esc (focus back on the toolbar button),
// on a press outside and on a scroll. `focus` = what gets the focus when it opens (airtable.com: a different
// thing per popup); without it the box itself takes the focus.
export function Popover({
  at,
  anchorRef,
  onClose,
  className,
  label,
  role = 'dialog',
  focus,
  itemSelector,
  children,
}: {
  at: At;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  className: string;
  label: string;
  role?: 'dialog' | 'menu';
  focus?: string;
  itemSelector?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePopup({ popupRef: ref, anchorRef, onClose, itemSelector });
  useEffect(() => {
    const target = focus ? ref.current?.querySelector<HTMLElement>(focus) : null;
    (target ?? ref.current)?.focus();
  }, [focus]); // runs once: focus is a fixed string per popup

  return createPortal(
    <div ref={ref} role={role} aria-label={label} tabIndex={-1} className={`view-pop ${className}`} style={at}>
      {children}
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

// "Filter ?", "Group by ?", "Sort by ?": a grey 500 title + a ? help button (decorative: Airtable links to its
// support pages)
export function PopTitle({ text, help }: { text: string; help: string }) {
  return (
    <div className="view-pop__title">
      <h2>{text}</h2>
      <button type="button" className="view-pop__help" aria-label={help}>
        <AppIcon name="Question" size={16} />
      </button>
    </div>
  );
}

// Typing in a "Find a field" box keeps the fields whose name contains it (any case)
export function matching(fields: FieldSummary[], query: string) {
  const q = query.trim().toLowerCase();
  return q ? fields.filter((f) => f.name.toLowerCase().includes(q)) : fields;
}

export type Common = { at: At; anchorRef: RefObject<HTMLElement | null>; onClose: () => void };

// index null = the picker of "Add another sort"
export type Picker = { index: number | null; top: number; left: number; width: number };

// "Find a field" over a box: typing filters, ↓/↑ move the highlight, Enter or a click picks, Esc closes only this
// (preventDefault: usePopup then leaves the popup open, lesson 41's rule). It's INSIDE the popup's box (fixed, so
// it can stick out), so clicks on it don't count as "outside".
export function SortFieldPicker({
  at,
  fields,
  onPick,
  onClose,
}: {
  at: { top: number; left: number; width: number };
  fields: FieldSummary[];
  onPick: (field: FieldSummary) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = matching(fields, query);
  return (
    <div className="sort-picker" style={at}>
      <input
        autoFocus
        className="sort-picker__input"
        role="combobox"
        aria-expanded="true"
        aria-label="Find a field"
        placeholder="Find a field"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, list.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && list[active]) {
            onPick(list[active]);
          }
        }}
      />
      <hr className="sort-picker__line" />
      <ul role="listbox" aria-label="Fields" className="sort-picker__list">
        {list.map((f, i) => (
          <li
            key={f.id}
            role="option"
            aria-selected={i === active}
            className={i === active ? 'sort-picker__option is-active' : 'sort-picker__option'}
            onMouseEnter={() => setActive(i)}
            onClick={() => onPick(f)}
          >
            <AppIcon name={FIELD_ICON[f.type]} size={16} />
            <span>{f.name}</span>
          </li>
        ))}
        {list.length === 0 && <li className="sort-picker__empty">No results</li>}
      </ul>
    </div>
  );
}

// The direction menu (measured: role=dialog 200 wide, listbox "Sort direction", options aria-label ascending /
// descending, a Check on the chosen one). The chosen option gets the focus; ↓/↑ swap, Enter/Space pick, Esc closes it.
export function SortDirectionMenu({
  at,
  labels,
  value,
  onPick,
  onClose,
}: {
  at: { top: number; left: number };
  labels: [string, string];
  value: SortSpec['direction'];
  onPick: (direction: SortSpec['direction']) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }, []);
  const options = [
    { value: 'asc', label: labels[0], aria: 'ascending' },
    { value: 'desc', label: labels[1], aria: 'descending' },
  ] as const;
  return (
    <div role="dialog" className="sort-dir-menu" style={at}>
      <ul
        ref={ref}
        role="listbox"
        aria-label="Sort direction"
        tabIndex={-1}
        className="sort-dir-menu__list"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
            items[items.indexOf(document.activeElement as HTMLElement) === 0 ? 1 : 0]?.focus();
          }
        }}
      >
        {options.map((o) => (
          <li
            key={o.value}
            role="option"
            aria-label={o.aria}
            aria-selected={o.value === value}
            tabIndex={-1}
            className="sort-dir-menu__option"
            onClick={() => onPick(o.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(o.value);
              }
            }}
          >
            <span>{o.label}</span>
            {o.value === value && <AppIcon name="Check" size={16} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

// One field row in the Group / Sort lists: 26 tall, its type icon at .75, the name 12px after it.
// onPick: picks it (Sort lesson 46, Group lesson 48).
export function FieldOption({ field, onPick }: { field: FieldSummary; onPick?: () => void }) {
  return (
    <div role="option" aria-selected="false" tabIndex={-1} className="view-pop__option" onClick={onPick}>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="view-pop__option-icon" />
      <span>{field.name}</span>
    </div>
  );
}

// ---- Color (293 wide): two big choices, the first one has the focus. Decorative (colouring rows needs the grid). ----
const COLOR_CHOICES: { icon: IconName; title: string; note: string }[] = [
  { icon: 'CaretCircleDown', title: 'Select field', note: 'Color records the same as a single select field' },
  { icon: 'FadersHorizontal', title: 'Conditions', note: 'Color records based on conditions' },
];

export function ColorPopover(common: Common) {
  return (
    <Popover {...common} className="color-pop" label="Color" focus=".color-pop__choice">
      {COLOR_CHOICES.map((c) => (
        <button key={c.title} type="button" className="color-pop__choice" onClick={common.onClose}>
          <span className="color-pop__title">
            <AppIcon name={c.icon} size={16} />
            {c.title}
          </span>
          <span className="color-pop__note">{c.note}</span>
        </button>
      ))}
    </Popover>
  );
}

// ---- Row height (a 240 wide menu). Picking a height works here (ours: it closes the menu and the ✓ moves; the grid
// uses it in lesson 32). ↓ / ↑ move the focus like airtable.com, starting on the ticked height. Wrap headers is
// decorative. ----
export function RowHeightMenu({
  value,
  onChange,
  ...common
}: Common & { value: RowHeight; onChange: (v: RowHeight) => void }) {
  return (
    <Popover
      {...common}
      className="base-menu height-menu"
      label="Row height"
      role="menu"
      focus="[aria-checked='true']"
      itemSelector="[role^='menuitem']"
    >
      <div role="group" aria-label="Select a row height">
        {ROW_HEIGHTS.map((h) => (
          <button
            key={h.value}
            type="button"
            role="menuitemradio"
            aria-checked={h.value === value}
            tabIndex={-1}
            className="base-menu__item"
            onClick={() => {
              onChange(h.value);
              common.onClose();
            }}
          >
            <AppIcon name={h.icon} size={16} />
            <span className="table-menu__label">{h.label}</span>
            {h.value === value && <AppIcon name="Check" size={16} className="height-menu__check" />}
          </button>
        ))}
      </div>
      <div className="base-menu__divider" role="separator" />
      <button type="button" role="menuitemcheckbox" aria-checked="false" tabIndex={-1} className="base-menu__item">
        <AppIcon name="WrapText" size={16} />
        <span className="table-menu__label">Wrap headers</span>
      </button>
    </Popover>
  );
}

// ---- Share and sync (424 wide). All four are decorative (sharing = lesson 52); the box itself has the focus. The
// "Interface pages can now be shared publicly" promo inside it is a dismissible box: skipped. ----
const SHARE_GROUPS: { icon: IconName; label: string; more?: boolean }[][] = [
  [{ icon: 'Link', label: 'Create link to view' }],
  [
    { icon: 'Lightning', label: 'Sync data to another base', more: true },
    { icon: 'CodeSimple', label: 'Embed this view' },
  ],
  [{ icon: 'Form', label: 'Create a form view' }],
];

export function ShareViewMenu(common: Common) {
  return (
    <Popover {...common} className="base-menu share-menu" label="Share view">
      {SHARE_GROUPS.map((group, g) => (
        <div key={g}>
          {g > 0 && <div className="share-menu__divider" role="presentation" />}
          {group.map((item) => (
            <button key={item.label} type="button" className="base-menu__item" onClick={common.onClose}>
              <AppIcon name={item.icon} size={16} />
              <span className="table-menu__label">{item.label}</span>
              {item.more && <AppIcon name="ChevronRight" size={16} className="share-menu__more" />}
            </button>
          ))}
        </div>
      ))}
    </Popover>
  );
}
