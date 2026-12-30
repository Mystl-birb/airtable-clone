'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { GROUP_MAX, SORT_MAX, type FieldSummary, type FieldType, type GroupSpec, type SortSpec } from '@airtable/contract';
import { sortLabels } from '@/lib/useViewSorts';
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
function matching(fields: FieldSummary[], query: string) {
  const q = query.trim().toLowerCase();
  return q ? fields.filter((f) => f.name.toLowerCase().includes(q)) : fields;
}

export type Common = { at: At; anchorRef: RefObject<HTMLElement | null>; onClose: () => void };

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

// ---- Group (280 wide). airtable.com suggests the single select fields first ("Pick a field to group by"); "See all
// fields" opens the rest below them (what airtable.com shows then: measured in lesson 48, the list grows to 380).
// Lesson 48: picking a field groups by it (A → Z), and the popup becomes the editor below. ----
type GroupProps = Common & {
  fields: FieldSummary[];
  groups: GroupSpec[];
  onChange: (groups: GroupSpec[]) => void;
  onCollapseAll: () => void;
  onExpandAll: () => void;
};

export function GroupPopover(props: GroupProps) {
  return props.groups.length === 0 ? <GroupFieldList {...props} /> : <GroupEditor {...props} />;
}

function GroupFieldList({ fields, onChange, ...common }: GroupProps) {
  const [all, setAll] = useState(false);
  const suggested = fields.filter((f) => f.type === 'singleSelect');
  const rest = fields.filter((f) => f.type !== 'singleSelect');
  const pick = (field: FieldSummary) => onChange([{ fieldId: field.id, direction: 'asc' }]);
  return (
    <Popover at={common.at} anchorRef={common.anchorRef} onClose={common.onClose} className="group-pop" label="Group by">
      <PopTitle text="Group by" help="Learn more about grouping" />
      <hr className="view-pop__line" />
      <p className="group-pop__hint">Pick a field to group by</p>
      <div role="listbox" aria-label="Pick a field to group by">
        {(all ? [...suggested, ...rest] : suggested).map((f) => (
          <FieldOption key={f.id} field={f} onPick={() => pick(f)} />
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

// The editor (measured, scratchpad base32/ #065): 480 wide (508 with 2 levels: ours keeps 480, the ⋯ and trash
// fit), body padding 12. Title row: "Group by ?" + "Collapse all" / "Expand all" (11px/18 at .75, 12 apart) at the
// right. Rows like the Sort editor's (field 240 "Group field", direction 120, 12 after each) + ⋯ 24x28 (the empty
// groups menu) + Trash 28 at .5 "Remove group". "Add subgroup" 32 tall. Grey footer: 11px/17.6 text + a blue link
// (decorative). Picker: 240 wide at the field box's left, 34 under its top (measured). Direction menu = Sort's.
function GroupEditor({ fields, groups, onChange, onCollapseAll, onExpandAll, at, anchorRef, onClose }: GroupProps) {
  const [picker, setPicker] = useState<Picker | null>(null);
  const [dirMenu, setDirMenu] = useState<{ index: number; top: number; left: number } | null>(null);
  const [emptyMenu, setEmptyMenu] = useState<{ index: number; top: number; left: number } | null>(null);
  // ours: the ⋯ menu's choice is remembered but changes nothing (empty groups never show: the groups come from
  // the rows that exist)
  const [showEmpty, setShowEmpty] = useState(false);
  const byId = new Map(fields.map((f) => [f.id, f]));
  const unused = fields.filter((f) => !groups.some((g) => g.fieldId === f.id));
  const change = (index: number, patch: Partial<GroupSpec>) =>
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)));

  function closeAll() {
    setPicker(null);
    setDirMenu(null);
    setEmptyMenu(null);
  }
  function openPicker(index: number | null, box: HTMLElement) {
    const same = picker && picker.index === index;
    closeAll();
    if (same) return;
    const r = box.getBoundingClientRect();
    setPicker({ index, top: r.top + 34, left: r.left, width: 240 });
  }
  function openDirMenu(index: number, box: HTMLElement) {
    const same = dirMenu?.index === index;
    closeAll();
    if (same) return;
    const r = box.getBoundingClientRect();
    setDirMenu({ index, top: r.bottom + 8, left: r.left });
  }
  function openEmptyMenu(index: number, box: HTMLElement) {
    const same = emptyMenu?.index === index;
    closeAll();
    if (same) return;
    const r = box.getBoundingClientRect();
    setEmptyMenu({ index, top: r.bottom + 8, left: r.left }); // place = ours (not in a dump)
  }
  function pickField(field: FieldSummary) {
    if (!picker) return;
    if (picker.index === null) onChange([...groups, { fieldId: field.id, direction: 'asc' }]);
    else change(picker.index, { fieldId: field.id });
    setPicker(null);
  }
  function closeInner(e: React.PointerEvent) {
    if (!(e.target as Element).closest('.sort-picker, .sort-dir-menu, .group-empty-menu, [data-sort-opener]')) closeAll();
  }
  const menuGroup = dirMenu ? groups[dirMenu.index] : undefined;

  return (
    <Popover at={at} anchorRef={anchorRef} onClose={onClose} className="sort-edit group-edit" label="Group by">
      <div onPointerDown={closeInner}>
        <div className="sort-edit__body">
          <div className="group-edit__head">
            <PopTitle text="Group by" help="Learn more about grouping" />
            <div className="group-edit__all">
              <button type="button" className="group-edit__all-btn" onClick={onCollapseAll}>
                Collapse all
              </button>
              <button type="button" className="group-edit__all-btn" onClick={onExpandAll}>
                Expand all
              </button>
            </div>
          </div>
          <hr className="view-pop__line" />
          <ul className="sort-edit__list group-edit__list">
            {groups.map((g, i) => {
              const field = byId.get(g.fieldId);
              if (!field) return null;
              const [up, down] = sortLabels(field.type);
              return (
                <li key={g.fieldId} className="sort-edit__row">
                  <button
                    type="button"
                    role="combobox"
                    aria-label="Group field"
                    aria-expanded={picker?.index === i}
                    data-sort-opener
                    className="sort-edit__field"
                    onClick={(e) => openPicker(i, e.currentTarget)}
                  >
                    <span className="sort-edit__text">{field.name}</span>
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={dirMenu?.index === i}
                    data-sort-opener
                    className="sort-edit__dir"
                    onClick={(e) => openDirMenu(i, e.currentTarget)}
                  >
                    <span className="sort-edit__text">{g.direction === 'asc' ? up : down}</span>
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Open or hide menu for group level options"
                    aria-haspopup="true"
                    aria-expanded={emptyMenu?.index === i}
                    data-sort-opener
                    className="group-edit__more"
                    onClick={(e) => openEmptyMenu(i, e.currentTarget)}
                  >
                    <AppIcon name="Overflow" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove group"
                    className="sort-edit__remove"
                    onClick={() => onChange(groups.filter((_, j) => j !== i))}
                  >
                    <AppIcon name="Trash" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
          {unused.length > 0 && groups.length < GROUP_MAX && (
            <button
              type="button"
              className="sort-edit__add group-edit__add"
              aria-expanded={picker?.index === null}
              data-sort-opener
              onClick={(e) => openPicker(null, e.currentTarget)}
            >
              <AppIcon name="Plus" size={16} />
              Add subgroup
            </button>
          )}
        </div>
        <div className="group-edit__foot">
          Summarize your records further with a pivot table in an
          <a href="#" className="group-edit__link" onClick={(e) => e.preventDefault()}>
            interface dashboard layout
          </a>
        </div>
        {picker && (
          <SortFieldPicker
            at={{ top: picker.top, left: picker.left, width: picker.width }}
            fields={unused}
            onPick={pickField}
            onClose={() => setPicker(null)}
          />
        )}
        {dirMenu && menuGroup && (
          <SortDirectionMenu
            at={{ top: dirMenu.top, left: dirMenu.left }}
            labels={sortLabels(byId.get(menuGroup.fieldId)?.type ?? 'singleLineText')}
            value={menuGroup.direction}
            onPick={(direction) => {
              change(dirMenu.index, { direction });
              setDirMenu(null);
            }}
            onClose={() => setDirMenu(null)}
          />
        )}
        {emptyMenu && (
          <div
            role="menu"
            aria-label="Group level options"
            className="group-empty-menu"
            style={{ top: emptyMenu.top, left: emptyMenu.left }}
          >
            <div role="group" aria-label="Show or hide empty groups">
              {[
                { show: false, label: 'Hide groups with no records' },
                { show: true, label: 'Show groups with no records' },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  role="menuitemradio"
                  aria-checked={showEmpty === o.show}
                  className="group-empty-menu__item"
                  onClick={() => {
                    setShowEmpty(o.show);
                    setEmptyMenu(null);
                  }}
                >
                  <span>{o.label}</span>
                  {showEmpty === o.show && <AppIcon name="Check" size={16} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Popover>
  );
}

// Lesson 46b: + the "Automatically sort records" switch and, while it's off, Cancel / Sort (sort once)
type SortProps = Common & {
  fields: FieldSummary[];
  sorts: SortSpec[];
  autoSort: boolean;
  onChange: (sorts: SortSpec[]) => void;
  onAutoSort: (on: boolean) => void;
  onSortOnce: () => void;
};

export function SortPopover(props: SortProps) {
  return props.sorts.length === 0 ? <SortFieldList {...props} /> : <SortEditor {...props} />;
}

function SortFieldList({ fields, onChange, at, anchorRef, onClose }: SortProps) {
  const [query, setQuery] = useState('');
  const list = matching(fields, query);
  const pick = (field: FieldSummary) => onChange([{ fieldId: field.id, direction: 'asc' }]);
  return (
    <Popover at={at} anchorRef={anchorRef} onClose={onClose} className="sort-pop" label="Sort by" focus="input">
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
          onKeyDown={(e) => {
            if (e.key === 'Enter' && list[0]) pick(list[0]);
          }}
        />
      </div>
      <div role="listbox" aria-label="Pick a field to sort by" className="sort-pop__list">
        {list.map((f) => (
          <FieldOption key={f.id} field={f} onPick={() => pick(f)} />
        ))}
      </div>
    </Popover>
  );
}

// index null = the picker of "Add another sort"
type Picker = { index: number | null; top: number; left: number; width: number };

function SortEditor({ fields, sorts, autoSort, onChange, onAutoSort, onSortOnce, at, anchorRef, onClose }: SortProps) {
  // Lesson 46b: a row is dragged by its handle (2+ sorts). drag.order = the list while dragging; saved once, on drop.
  // Native drag like the Hide fields list (airtable.com: the other rows slide aside; ours: they jump).
  const [drag, setDrag] = useState<{ id: string; order: SortSpec[] } | null>(null);
  const shown = drag?.order ?? sorts;
  function dragOver(e: React.DragEvent, over: SortSpec) {
    if (!drag) return;
    e.preventDefault(); // "a drop is allowed here"
    if (drag.id === over.fieldId) return;
    const moved = drag.order.find((s) => s.fieldId === drag.id)!;
    const next = drag.order.filter((s) => s.fieldId !== drag.id);
    next.splice(drag.order.findIndex((s) => s.fieldId === over.fieldId), 0, moved); // takes the hovered row's place
    setDrag({ id: drag.id, order: next });
  }
  function dragEnd() {
    if (drag && drag.order.map((s) => s.fieldId).join() !== sorts.map((s) => s.fieldId).join()) onChange(drag.order);
    setDrag(null);
  }
  const [picker, setPicker] = useState<Picker | null>(null);
  const [dirMenu, setDirMenu] = useState<{ index: number; top: number; left: number } | null>(null);
  const byId = new Map(fields.map((f) => [f.id, f]));
  const unused = fields.filter((f) => !sorts.some((s) => s.fieldId === f.id)); // a field is sorted once at most

  const change = (index: number, patch: Partial<SortSpec>) =>
    onChange(sorts.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  // Measured: the picker covers the box from 30px under its top, 225 wide (a row's field) or 428 ("Add another")
  function openPicker(index: number | null, box: HTMLElement) {
    setDirMenu(null);
    if (picker && picker.index === index) return setPicker(null); // a second click closes it
    const r = box.getBoundingClientRect();
    setPicker({ index, top: r.top + 30, left: r.left, width: index === null ? 428 : 225 });
  }
  // Measured: the direction menu 8px under its box, left edges lined up
  function openDirMenu(index: number, box: HTMLElement) {
    setPicker(null);
    if (dirMenu?.index === index) return setDirMenu(null);
    const r = box.getBoundingClientRect();
    setDirMenu({ index, top: r.bottom + 8, left: r.left });
  }
  function pickField(field: FieldSummary) {
    if (!picker) return;
    if (picker.index === null) onChange([...sorts, { fieldId: field.id, direction: 'asc' }]);
    else change(picker.index, { fieldId: field.id });
    setPicker(null);
  }
  // A press anywhere else inside the popup closes the picker / direction menu (a press outside closes all of it)
  function closeInner(e: React.PointerEvent) {
    if (!(e.target as Element).closest('.sort-picker, .sort-dir-menu, [data-sort-opener]')) {
      setPicker(null);
      setDirMenu(null);
    }
  }
  const menuSort = dirMenu ? sorts[dirMenu.index] : undefined;

  return (
    <Popover
      at={at}
      anchorRef={anchorRef}
      onClose={onClose}
      className={`sort-edit${sorts.length > 1 ? ' is-multi' : ''}`}
      label="Sort by"
    >
      <div onPointerDown={closeInner}>
        <div className="sort-edit__body">
          <PopTitle text="Sort by" help="Learn more about sorting" />
          <hr className="view-pop__line" />
          <ul className="sort-edit__list">
            {shown.map((s, i) => {
              const field = byId.get(s.fieldId);
              if (!field) return null;
              const [up, down] = sortLabels(field.type);
              return (
                <li
                  key={s.fieldId}
                  className={`sort-edit__row${drag?.id === s.fieldId ? ' is-dragging' : ''}`}
                  onDragOver={(e) => dragOver(e, s)}
                  onDrop={(e) => e.preventDefault()}
                >
                  <button
                    type="button"
                    role="combobox"
                    aria-label="Sort field"
                    aria-expanded={picker?.index === i}
                    data-sort-opener
                    className="sort-edit__field"
                    onClick={(e) => openPicker(i, e.currentTarget)}
                  >
                    <span className="sort-edit__text">{field.name}</span>
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={dirMenu?.index === i}
                    data-sort-opener
                    className="sort-edit__dir"
                    onClick={(e) => openDirMenu(i, e.currentTarget)}
                  >
                    <span className="sort-edit__text">{s.direction === 'asc' ? up : down}</span>
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove sort"
                    className="sort-edit__remove"
                    onClick={() => onChange(sorts.filter((_, j) => j !== i))}
                  >
                    <AppIcon name="X" size={16} />
                  </button>
                  {sorts.length > 1 && (
                    <span
                      className="sort-edit__drag"
                      aria-hidden="true"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        // the drag picture = the whole row, held where the mouse grabbed it
                        const row = e.currentTarget.closest('li')!;
                        const r = row.getBoundingClientRect();
                        e.dataTransfer.setDragImage(row, e.clientX - r.left, e.clientY - r.top);
                        setPicker(null);
                        setDirMenu(null);
                        setDrag({ id: s.fieldId, order: sorts });
                      }}
                      onDragEnd={dragEnd}
                    >
                      <AppIcon name="DotsSixVertical" size={16} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {unused.length > 0 && sorts.length < SORT_MAX && (
            <button
              type="button"
              className="sort-edit__add"
              aria-expanded={picker?.index === null}
              data-sort-opener
              onClick={(e) => openPicker(null, e.currentTarget)}
            >
              <AppIcon name="Plus" size={16} />
              Add another sort
            </button>
          )}
        </div>
        <div className="sort-edit__foot">
          {/* Lesson 46b: off = rows keep their order; "Sort" orders them once, "Cancel" only closes (measured) */}
          <button
            type="button"
            role="switch"
            aria-checked={autoSort}
            className="sort-edit__auto"
            onClick={() => onAutoSort(!autoSort)}
          >
            <span className="dup-switch__track">
              <span className="dup-switch__knob" />
            </span>
            Automatically sort records
          </button>
          {!autoSort && (
            <div className="sort-edit__actions">
              <button type="button" className="sort-edit__cancel" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="sort-edit__once" onClick={onSortOnce}>
                Sort
              </button>
            </div>
          )}
        </div>
        {picker && (
          <SortFieldPicker
            at={{ top: picker.top, left: picker.left, width: picker.width }}
            fields={unused}
            onPick={pickField}
            onClose={() => setPicker(null)}
          />
        )}
        {dirMenu && menuSort && (
          <SortDirectionMenu
            at={{ top: dirMenu.top, left: dirMenu.left }}
            labels={sortLabels(byId.get(menuSort.fieldId)?.type ?? 'singleLineText')}
            value={menuSort.direction}
            onPick={(direction) => {
              change(dirMenu.index, { direction });
              setDirMenu(null);
            }}
            onClose={() => setDirMenu(null)}
          />
        )}
      </div>
    </Popover>
  );
}

// "Find a field" over a box: typing filters, ↓/↑ move the highlight, Enter or a click picks, Esc closes only this
// (preventDefault: usePopup then leaves the popup open, lesson 41's rule). It's INSIDE the popup's box (fixed, so
// it can stick out), so clicks on it don't count as "outside".
function SortFieldPicker({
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
function SortDirectionMenu({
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
function FieldOption({ field, onPick }: { field: FieldSummary; onPick?: () => void }) {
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