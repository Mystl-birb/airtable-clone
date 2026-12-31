'use client';

// The toolbar's "Sort" popup (lessons 46a + 46b, split out of ToolbarPopups.tsx): the field list when nothing is sorted
// (SortFieldList), then the editor (SortEditor: one row per sort, drag to reorder, Add another sort, the "Automatically
// sort records" switch with Cancel / Sort).
import { useState } from 'react';
import { SORT_MAX, type FieldSummary, type SortSpec } from '@airtable/contract';
import { sortLabels } from '@/lib/views/useViewSorts';
import { AppIcon } from '@/components/ui/AppIcon';
import {
  Popover,
  PopTitle,
  matching,
  type Common,
  type Picker,
  SortFieldPicker,
  SortDirectionMenu,
  FieldOption,
} from './ToolbarPopups';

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
