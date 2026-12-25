'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary } from '@airtable/contract';
import { AppIcon, type IconName } from './AppIcon';
import { usePopup } from '@/lib/usePopup';
import { FIELD_ICON } from '@/lib/fieldIcons';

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
function Popover({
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
function PopTitle({ text, help }: { text: string; help: string }) {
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
function matching(fields: FieldSummary[], query: string) {
  const q = query.trim().toLowerCase();
  return q ? fields.filter((f) => f.name.toLowerCase().includes(q)) : fields;
}

type Common = { at: At; anchorRef: RefObject<HTMLElement | null>; onClose: () => void };

// ---- Hide fields (320 wide). Every field but the primary one, each with a switch. The "Find a field" box has
// the focus and filters the list (ours: it works). Switches, Hide all / Show all, the ? and the field-type funnel
// are decorative until lesson 45 (hide fields). ----
export function HideFieldsPopover({ fields, ...common }: Common & { fields: FieldSummary[] }) {
  const [query, setQuery] = useState('');
  const shown = matching(
    fields.filter((f) => !f.isPrimary),
    query,
  );
  return (
    <Popover {...common} className="hide-pop" label="Hide fields" focus="input">
      <div className="hide-pop__search">
        <input
          className="hide-pop__input"
          aria-label="Find a field"
          placeholder="Find a field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="view-pop__help hide-pop__help" aria-label="Learn more about hiding fields">
          <AppIcon name="Question" size={16} />
        </button>
        <button type="button" className="hide-pop__type" aria-label="Filter by field type" title="Filter by field type">
          <AppIcon name="FunnelSimple" size={12} />
        </button>
      </div>
      <ul className="hide-pop__list">
        {shown.map((f) => (
          <li key={f.id}>
            <button type="button" role="switch" aria-checked="true" className="hide-pop__row">
              <span className="dup-switch__track hide-pop__switch">
                <span className="dup-switch__knob" />
              </span>
              <AppIcon name={FIELD_ICON[f.type]} size={16} className="hide-pop__icon" />
              <span className="hide-pop__name">{f.name}</span>
              <AppIcon name="DotsSixVertical" size={16} className="hide-pop__drag" />
            </button>
          </li>
        ))}
      </ul>
      <div className="hide-pop__foot">
        <button type="button" className="hide-pop__all">
          Hide all
        </button>
        <button type="button" className="hide-pop__all">
          Show all
        </button>
      </div>
    </Popover>
  );
}

// ---- Filter (328 wide). The Omni box (ask AI for filters) and the two Add buttons are decorative until lesson 47.
// airtable.com puts the focus on "Add condition". ----
export function FilterPopover(common: Common) {
  return (
    <Popover {...common} className="filter-pop" label="Filter" focus=".filter-pop__add">
      <PopTitle text="Filter" help="Learn more about filtering your views" />
      <hr className="view-pop__line filter-pop__line" />
      <div className="filter-pop__omni">
        <AppIcon name="Omni" size={24} className="filter-pop__omni-icon" />
        <textarea
          className="filter-pop__ask"
          rows={1}
          aria-label="Ask AI to generate filters"
          placeholder="Describe how to filter this view"
        />
      </div>
      <p className="filter-pop__empty">No filter conditions are applied</p>
      <div className="filter-pop__foot">
        <button type="button" className="filter-pop__add">
          <AppIcon name="Plus" size={12} />
          Add condition
        </button>
        <button type="button" className="filter-pop__add filter-pop__add--group">
          <AppIcon name="Plus" size={12} />
          Add condition group
        </button>
        <button type="button" className="view-pop__help" aria-label="Learn more about advanced filtering">
          <AppIcon name="Question" size={16} />
        </button>
      </div>
    </Popover>
  );
}

// ---- Group (280 wide). airtable.com suggests the single select fields first ("Pick a field to group by"); "See all
// fields" opens the rest below them (ours: it works, the ⌄ turns; what airtable.com shows then was not captured).
// Picking a field is decorative until lesson 48. ----
export function GroupPopover({ fields, ...common }: Common & { fields: FieldSummary[] }) {
  const [all, setAll] = useState(false);
  const suggested = fields.filter((f) => f.type === 'singleSelect');
  const rest = fields.filter((f) => f.type !== 'singleSelect');
  return (
    <Popover {...common} className="group-pop" label="Group by">
      <PopTitle text="Group by" help="Learn more about grouping" />
      <hr className="view-pop__line" />
      <p className="group-pop__hint">Pick a field to group by</p>
      <div role="listbox" aria-label="Pick a field to group by">
        {(all ? [...suggested, ...rest] : suggested).map((f) => (
          <FieldOption key={f.id} field={f} />
        ))}
      </div>
      <hr className="view-pop__line" />
      <button type="button" className="view-pop__option" aria-expanded={all} onClick={() => setAll(!all)}>
        <AppIcon name="ChevronDown" size={16} className={`view-pop__option-icon${all ? ' is-open' : ''}`} />
        <span>See all fields</span>
      </button>
    </Popover>
  );
}

// ---- Sort (320 wide). The "Find a field" box has the focus and filters the list (ours: it works); picking a
// field is decorative until lesson 46. ----
export function SortPopover({ fields, ...common }: Common & { fields: FieldSummary[] }) {
  const [query, setQuery] = useState('');
  return (
    <Popover {...common} className="sort-pop" label="Sort by" focus="input">
      <PopTitle text="Sort by" help="Learn more about sorting" />
      <hr className="view-pop__line" />
      <div className="sort-pop__search">
        <AppIcon name="MagnifyingGlass" size={16} />
        <input
          className="sort-pop__input"
          role="combobox"
          aria-expanded="true"
          aria-label="Find a field"
          placeholder="Find a field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div role="listbox" aria-label="Pick a field to sort by" className="sort-pop__list">
        {matching(fields, query).map((f) => (
          <FieldOption key={f.id} field={f} />
        ))}
      </div>
    </Popover>
  );
}

// One field row in the Group / Sort lists: 26 tall, its type icon at .75, the name 12px after it
function FieldOption({ field }: { field: FieldSummary }) {
  return (
    <div role="option" aria-selected="false" tabIndex={-1} className="view-pop__option">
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