'use client';

import { useState } from 'react';
import {
  DATE_MODES,
  DATE_MODE_LABEL,
  FILTER_DEPTH_MAX,
  FILTER_MAX,
  FILTER_OPERATOR_LABEL,
  WITHIN_MODES,
  asDateFilter,
  filterOperators,
  filterSize,
  filterValueKind,
  isGroup,
  mapFilterConditions,
  modeNeedsDays,
  type DateFilter,
  type FieldSummary,
  type FilterCondition,
  type FilterConjunction,
  type FilterNode,
  type FilterOperator,
  type ViewFilters,
} from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ChoicePill } from '@/components/fields/Choices';
import { UserAvatar } from '@/components/fields/Users';
import { Popover, PopTitle, type Common } from './ToolbarPopups';
import { FIELD_ICON } from '@/lib/format/fieldIcons';
import { ROOT, depthOf, findNode, move, removeNode, updateList, updateNode } from '@/lib/views/filterTree';
import { useCollaborators } from '@/lib/records/useRecords';
import {
  type Part,
  type Drop,
  type Ctx,
  NO_PEOPLE,
  blankCondition,
  newGroup,
  retarget,
  rowsWidth,
  FilterList,
} from './FilterConditionRowsAndGroups';
import { AddMenu, FilterDrop } from './FilterAddMenuAndOptionDropdown';

// ---- Filter (lessons 47a/47b, measured: scratchpad base29/ + base30/). Empty: 327.5 wide, "No filter conditions are
// applied". With conditions: as wide as its rows (right edge fixed), "In this view, show records", then the tree:
// conditions and groups (a grey box with its own and/or, + menu, trash, drag). Every change saves the whole tree
// (text and numbers 300 ms after the last key, ours). Focus starts on "Add condition" (measured).
export function FilterPopover({
  tableId,
  fields,
  filters,
  onChange,
  ...common
}: Common & {
  tableId: string;
  fields: FieldSummary[]; // the view's order, primary first
  filters: ViewFilters;
  onChange: (next: ViewFilters) => void;
}) {
  const people = useCollaborators(tableId).data ?? NO_PEOPLE;
  const [drop, setDrop] = useState<Drop | null>(null);
  const byId = new Map(fields.map((f) => [f.id, f]));
  // a field deleted just now: its conditions leave (the server leaves them out too)
  const nodes = mapFilterConditions(filters.conditions, (c) => (byId.has(c.fieldId) ? c : null));
  const has = nodes.length > 0;
  const full = filterSize(nodes).count >= FILTER_MAX;

  const save = (next: FilterNode[]) => onChange({ ...filters, conditions: next });
  const replace = (c: FilterCondition) => save(updateNode(nodes, c.id, () => c));
  const addTo = (parentId: string, node: FilterNode) => {
    if (!full) save(updateList(nodes, parentId, (list) => [...list, node]));
  };
  const setConjunction = (parentId: string, conjunction: FilterConjunction) => {
    if (parentId === ROOT) onChange({ ...filters, conjunction });
    else save(updateNode(nodes, parentId, (g) => (isGroup(g) ? { ...g, conjunction } : g)));
  };

  // One dropdown at a time; the same button again closes it. Measured: 4 under the button (and/or + the + menu: 8),
  // left edges lined up.
  function openDrop(nodeId: string, part: Part, button: HTMLElement) {
    if (drop?.nodeId === nodeId && drop.part === part) return setDrop(null);
    const r = button.getBoundingClientRect();
    setDrop({ nodeId, part, anchor: button, left: r.left, top: r.bottom + (part === 'conj' || part === 'add' ? 8 : 4) });
  }

  function renderDrop() {
    if (!drop) return null;
    const close = (refocus: boolean) => {
      if (refocus) drop.anchor.focus();
      setDrop(null);
    };
    const base = { at: { left: drop.left, top: drop.top }, anchor: drop.anchor, onClose: close };

    if (drop.part === 'conj') {
      const owner = drop.nodeId === ROOT ? undefined : findNode(nodes, drop.nodeId);
      const current = owner && isGroup(owner) ? owner.conjunction : filters.conjunction;
      return (
        <FilterDrop
          {...base}
          width={100}
          items={(['and', 'or'] as const).map((w) => ({ key: w, text: w, node: <span>{w}</span>, picked: w === current }))}
          onPick={(w) => setConjunction(drop.nodeId, w === 'or' ? 'or' : 'and')}
        />
      );
    }
    if (drop.part === 'add') {
      // a group inside a group is fine, up to FILTER_DEPTH_MAX lists deep (ours)
      const canGroup = (depthOf(nodes, drop.nodeId) ?? FILTER_DEPTH_MAX) < FILTER_DEPTH_MAX;
      const owner = findNode(nodes, drop.nodeId);
      return (
        <AddMenu
          {...base}
          canGroup={canGroup && !full}
          onPick={(what) => {
            if (what === 'group') addTo(drop.nodeId, newGroup(owner && isGroup(owner) ? owner.conjunction : 'and'));
            else if (fields.length > 0) addTo(drop.nodeId, blankCondition(fields[0]));
          }}
        />
      );
    }

    const found = findNode(nodes, drop.nodeId);
    const condition = found && !isGroup(found) ? found : undefined;
    const field = condition && byId.get(condition.fieldId);
    if (!condition || !field) return null;

    if (drop.part === 'field') {
      return (
        <FilterDrop
          {...base}
          width={187}
          placeholder="Find a field"
          items={fields.map((f) => ({
            key: f.id,
            text: f.name,
            node: (
              <>
                <AppIcon name={FIELD_ICON[f.type]} size={16} />
                <span>{f.name}</span>
              </>
            ),
            picked: f.id === field.id,
          }))}
          onPick={(id) => {
            const next = byId.get(id);
            if (next && next.id !== field.id) replace(retarget(condition, field, next, condition.operator));
          }}
        />
      );
    }
    if (drop.part === 'operator') {
      return (
        <FilterDrop
          {...base}
          width={187}
          placeholder="Find an operator"
          items={filterOperators(field.type).map((op) => {
            const kind = filterValueKind(field.type, op);
            // measured: operators that take a value end in "..." in the list ("is...", "has any of..."); numbers not seen
            const dots = kind !== 'none' && kind !== 'number' ? '...' : '';
            return { key: op, text: FILTER_OPERATOR_LABEL[op], node: <span>{FILTER_OPERATOR_LABEL[op] + dots}</span>, picked: op === condition.operator };
          })}
          onPick={(op) => replace(retarget(condition, field, field, op as FilterOperator))}
        />
      );
    }
    if (drop.part === 'mode') {
      // lesson 47b: which day (or span of days) a date condition means. Measured list: 210 wide, "Find a date option".
      const kind = filterValueKind(field.type, condition.operator);
      const df = asDateFilter(condition.value);
      const modes: readonly DateFilter['mode'][] = kind === 'within' ? WITHIN_MODES : DATE_MODES;
      return (
        <FilterDrop
          {...base}
          width={210}
          placeholder="Find a date option"
          items={modes.map((m) => ({
            key: m,
            text: DATE_MODE_LABEL[m],
            node: <span>{DATE_MODE_LABEL[m] + (m === 'exactDate' || modeNeedsDays(m) ? '...' : '')}</span>,
            picked: df?.mode === m,
          }))}
          onPick={(m) => {
            const mode = m as DateFilter['mode'];
            const next: DateFilter = { mode };
            if (mode === 'exactDate' && df?.date) next.date = df.date;
            if (modeNeedsDays(mode) && df?.days !== undefined) next.days = df.days;
            replace({ ...condition, value: next });
          }}
        />
      );
    }

    // the value list: options of a select, or the base's users. Lists that take several stay open (measured).
    const kind = filterValueKind(field.type, condition.operator);
    const multi = kind === 'choices' || kind === 'users';
    const ids = new Set(
      Array.isArray(condition.value) ? condition.value : typeof condition.value === 'string' ? [condition.value] : [],
    );
    const pick = (id: string) => {
      if (!multi) return replace({ ...condition, value: id });
      const list = Array.isArray(condition.value) ? condition.value : [];
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      replace({ ...condition, value: next.length ? next : null });
    };
    if (field.type === 'singleCollaborator') {
      return (
        <FilterDrop
          {...base}
          width={274}
          placeholder="Find a user"
          keepOpen={multi}
          items={people.map((p) => ({
            key: p.id,
            text: p.name,
            node: (
              <span className="filter-cond__user">
                <UserAvatar user={p} size={20} />
                {p.name}
              </span>
            ),
            picked: ids.has(p.id),
          }))}
          onPick={pick}
        />
      );
    }
    if (field.type === 'singleSelect' || field.type === 'multipleSelects') {
      return (
        <FilterDrop
          {...base}
          width={249}
          placeholder="Find an option"
          keepOpen={multi}
          items={field.options.choices.map((ch) => ({
            key: ch.id,
            text: ch.name,
            node: <ChoicePill choice={ch} />,
            picked: ids.has(ch.id),
          }))}
          onPick={pick}
        />
      );
    }
    return null;
  }

  const ctx: Ctx = {
    byId,
    people,
    drop,
    openDrop,
    replace,
    remove: (id) => {
      setDrop(null);
      save(removeNode(nodes, id));
    },
    reorder: (parentId, from, to) => save(updateList(nodes, parentId, (list) => move(list, from, to))),
  };

  return (
    <Popover
      {...common}
      className={`filter-pop${has ? ' has-conditions' : ''}`}
      label="Filter"
      // no focus target: the box itself takes the focus, so "Add condition" is grey until pressed like airtable.com
      // (user's screenshot, 2026-12-30)
    >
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
      {has ? (
        <>
          <p className="filter-pop__lead">In this view, show records</p>
          {/* a scroll here would leave an open dropdown floating where it was: close it */}
          <div className="filter-pop__list" onScroll={() => setDrop(null)}>
            <div className="filter-pop__rows" style={{ width: rowsWidth(nodes, byId) }}>
              <FilterList nodes={nodes} conjunction={filters.conjunction} parentId={ROOT} prefix="" ctx={ctx} />
            </div>
          </div>
        </>
      ) : (
        <p className="filter-pop__empty">No filter conditions are applied</p>
      )}
      <div className="filter-pop__foot">
        <button
          type="button"
          className="filter-pop__add"
          onClick={() => fields.length > 0 && addTo(ROOT, blankCondition(fields[0]))}
          disabled={full}
        >
          <AppIcon name="Plus" size={12} />
          Add condition
        </button>
        <button
          type="button"
          className="filter-pop__add filter-pop__add--group"
          onClick={() => addTo(ROOT, newGroup(filters.conjunction))}
          disabled={full}
        >
          <AppIcon name="Plus" size={12} />
          Add condition group
        </button>
        <button type="button" className="view-pop__help" aria-label="Learn more about advanced filtering">
          <AppIcon name="Question" size={16} />
        </button>
        {/* airtable.com (user's screenshot, 2026-12-30). Ours: always shown, decorative (user's request) */}
        <span className="filter-pop__gap" aria-hidden="true" />
        <button type="button" className="filter-pop__copy">
          Copy from another view
        </button>
      </div>
      {renderDrop()}
    </Popover>
  );
}
