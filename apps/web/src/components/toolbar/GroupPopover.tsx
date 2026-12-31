'use client';

// The toolbar's "Group" popup (lesson 48, split out of ToolbarPopups.tsx): the field list when nothing is grouped
// (GroupFieldList), then the editor with one row per level (GroupEditor: field, direction, remove, Add subgroup,
// Collapse all / Expand all).
import { useState } from 'react';
import { GROUP_MAX, type FieldSummary, type GroupSpec } from '@airtable/contract';
import { sortLabels } from '@/lib/views/useViewSorts';
import { AppIcon } from '@/components/ui/AppIcon';
import {
  Popover,
  PopTitle,
  type Common,
  type Picker,
  SortFieldPicker,
  SortDirectionMenu,
  FieldOption,
} from './ToolbarPopups';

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
