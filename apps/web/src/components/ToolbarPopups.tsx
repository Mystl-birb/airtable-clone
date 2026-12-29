'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary, FieldType } from '@airtable/contract';
import { AppIcon, type IconName } from './AppIcon';
import { usePopup } from '@/lib/usePopup';
import { FIELD_ICON, FIELD_TYPE_NAME } from '@/lib/fieldIcons';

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

// ---- Hide fields (320 wide), working since lesson 45 (measured, scratchpad base25/). Every field but the primary
// one, in the view's order, each with a switch (on = shown). "Find a field" has the focus and filters the list; the
// funnel opens "Filter by field type" (the table's types; ticked ones filter the list too). Hide all / Show all act
// on the rows the list shows (ours: airtable.com's filtered case wasn't captured). A row is dragged to a new place
// (airtable.com: the whole row follows the mouse as a floating card; ours: the browser's own drag picture) and the
// other rows make room while it moves; the drop saves the order.
export function HideFieldsPopover({
  fields,
  hidden,
  onShowOrHide,
  onMove,
  ...common
}: Common & {
  fields: FieldSummary[]; // the table's fields in the view's order
  hidden: Set<string>;
  onShowOrHide: (fieldIds: string[], hide: boolean) => void;
  onMove: (fieldId: string, index: number, order: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<Set<FieldType>>(new Set());
  const [typeMenu, setTypeMenu] = useState<{ top: number; right: number } | null>(null);
  const typeButton = useRef<HTMLButtonElement>(null);
  const typeMenuRef = useRef<HTMLUListElement>(null);
  const [draft, setDraft] = useState<string[] | null>(null); // the order while a row is being dragged
  const [dragging, setDragging] = useState<string | null>(null);

  const others = fields.filter((f) => !f.isPrimary);
  const byId = new Map(others.map((f) => [f.id, f]));
  const ordered = draft ? draft.map((id) => byId.get(id)).filter((f) => f !== undefined) : others;
  const shown = matching(ordered, query).filter((f) => !types.size || types.has(f.type));
  // the menu's types: one row per type in the list (the primary field isn't in it), in FIELD_TYPE_NAME order
  const tableTypes = [...new Set(others.map((f) => f.type))].sort(
    (a, b) => FIELD_TYPE_NAME[a].order - FIELD_TYPE_NAME[b].order,
  );

  function openTypeMenu() {
    if (typeMenu) return setTypeMenu(null);
    const r = typeButton.current!.getBoundingClientRect();
    setTypeMenu({ top: r.bottom + 8, right: window.innerWidth - r.right }); // measured: 8 under, right edges equal
  }
  useEffect(() => {
    typeMenuRef.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus(); // measured: the first type
  }, [typeMenu]);
  function toggleType(type: FieldType) {
    const next = new Set(types);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    setTypes(next);
  }

  function dragProps(id: string): React.HTMLAttributes<HTMLLIElement> {
    return {
      draggable: true,
      onDragStart: (e) => {
        e.dataTransfer.effectAllowed = 'move';
        setDragging(id);
        setDraft(others.map((f) => f.id));
      },
      onDragOver: (e) => {
        if (!dragging || !draft) return;
        e.preventDefault();
        if (dragging === id) return;
        const next = draft.filter((f) => f !== dragging);
        next.splice(draft.indexOf(id), 0, dragging); // the dragged row takes the hovered row's place
        setDraft(next);
      },
      onDrop: (e) => e.preventDefault(),
      onDragEnd: () => {
        if (dragging && draft && draft.join() !== others.map((f) => f.id).join()) {
          onMove(dragging, draft.indexOf(dragging), draft);
        }
        setDragging(null);
        setDraft(null);
      },
    };
  }

  return (
    <Popover {...common} className="hide-pop" label="Hide fields" focus="input">
      <div
        className="hide-pop__body"
        onPointerDown={(e) => {
          // a press anywhere in the popup but the type menu (and its button) closes that menu
          const t = e.target as Node;
          if (typeMenu && !typeMenuRef.current?.contains(t) && !typeButton.current?.contains(t)) setTypeMenu(null);
        }}
      >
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
          <button
            ref={typeButton}
            type="button"
            className={types.size ? 'hide-pop__type is-on' : 'hide-pop__type'}
            aria-label="Filter by field type"
            title="Filter by field type"
            aria-haspopup="true"
            aria-expanded={!!typeMenu}
            onClick={openTypeMenu}
          >
            <AppIcon name="FunnelSimple" size={12} />
          </button>
        </div>
        <ul className="hide-pop__list">
          {shown.map((f) => {
            const on = !hidden.has(f.id);
            return (
              <li key={f.id} className={f.id === dragging ? 'is-dragging' : undefined} {...dragProps(f.id)}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  className="hide-pop__row"
                  onClick={() => onShowOrHide([f.id], on)}
                >
                  <span className="dup-switch__track hide-pop__switch">
                    <span className="dup-switch__knob" />
                  </span>
                  <AppIcon name={FIELD_ICON[f.type]} size={16} className="hide-pop__icon" />
                  <span className="hide-pop__name">{f.name}</span>
                  <AppIcon name="DotsSixVertical" size={16} className="hide-pop__drag" />
                </button>
              </li>
            );
          })}
          {!shown.length && <li className="hide-pop__empty">No fields found</li>}
        </ul>
        <div className="hide-pop__foot">
          <button
            type="button"
            className="hide-pop__all"
            onClick={() => {
              const ids = shown.filter((f) => !hidden.has(f.id)).map((f) => f.id);
              if (ids.length) onShowOrHide(ids, true);
            }}
          >
            Hide all
          </button>
          <button
            type="button"
            className="hide-pop__all"
            onClick={() => {
              const ids = shown.filter((f) => hidden.has(f.id)).map((f) => f.id);
              if (ids.length) onShowOrHide(ids, false);
            }}
          >
            Show all
          </button>
        </div>
        {typeMenu && (
          // measured: role=menu "Filter by field type" in a 6px-round popup, padding 12, rows 34 (icon 16 + 12),
          // a line, then "Clear selection" (at .5 while nothing is ticked). Ticks: ours (a ✓ on the right).
          <ul
            ref={typeMenuRef}
            role="menu"
            aria-label="Filter by field type"
            className="hide-types"
            style={typeMenu}
            onKeyDown={(e) => {
              const items = [...(typeMenuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
              const i = items.indexOf(document.activeElement as HTMLElement);
              if (e.key === 'Escape') {
                e.preventDefault(); // only this menu closes (usePopup skips a handled Esc)
                setTypeMenu(null);
                typeButton.current?.focus();
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
              }
            }}
          >
            {tableTypes.map((type) => (
              <li
                key={type}
                role="menuitemcheckbox"
                aria-checked={types.has(type)}
                tabIndex={-1}
                className="hide-types__item"
                onClick={() => toggleType(type)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleType(type);
                  }
                }}
                onMouseEnter={(e) => e.currentTarget.focus()}
              >
                <AppIcon name={FIELD_ICON[type]} size={16} />
                <span className="hide-types__label">{FIELD_TYPE_NAME[type].label}</span>
                {types.has(type) && <AppIcon name="Check" size={16} className="hide-types__check" />}
              </li>
            ))}
            <li role="presentation" className="hide-types__line" />
            <li
              role="menuitem"
              tabIndex={-1}
              aria-disabled={!types.size}
              className="hide-types__item hide-types__clear"
              onClick={() => setTypes(new Set())}
              onKeyDown={(e) => e.key === 'Enter' && setTypes(new Set())}
              onMouseEnter={(e) => e.currentTarget.focus()}
            >
              <span className="hide-types__label">Clear selection</span>
            </li>
          </ul>
        )}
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