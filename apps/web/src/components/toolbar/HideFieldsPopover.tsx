'use client';

// The toolbar's "Hide fields" popup (lessons 31 + 45, split out of ToolbarPopups.tsx): find a field, a switch per field,
// filter by field type, Hide all / Show all, drag to reorder the fields.
import { useEffect, useRef, useState } from 'react';
import type { FieldSummary, FieldType } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { FIELD_ICON, FIELD_TYPE_NAME } from '@/lib/format/fieldIcons';
import { Popover, matching, type Common } from './ToolbarPopups';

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
