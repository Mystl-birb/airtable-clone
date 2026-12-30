'use client';

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  DATE_MODES,
  DATE_MODE_LABEL,
  FILTER_DAYS_MAX,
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
  newFilterValue,
  type Collaborator,
  type DateFilter,
  type FieldSummary,
  type FilterCondition,
  type FilterConjunction,
  type FilterGroup,
  type FilterNode,
  type FilterOperator,
  type FilterValueKind,
  type ViewFilters,
} from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { ChoicePill } from './Choices';
import { UserAvatar } from './Users';
import { Popover, PopTitle, type Common } from './ToolbarPopups';
import { FIELD_ICON } from '@/lib/fieldIcons';
import { cellDate, formatDay, isoDay, parseDay, zoneLabel } from '@/lib/dates';
import { ROOT, depthOf, findNode, move, removeNode, updateList, updateNode } from '@/lib/filterTree';
import { useCollaborators } from '@/lib/useRecords';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

type DateFormat = Parameters<typeof formatDay>[1];
type DateField = Extract<FieldSummary, { type: 'date' | 'createdTime' }>;
type Value = FilterCondition['value'];
type Part = 'conj' | 'field' | 'operator' | 'value' | 'mode' | 'add';
// The one open dropdown: which node (a condition, a group, or for and/or the LIST: ROOT or a group id), which box,
// and its button (focus goes back there)
type Drop = { nodeId: string; part: Part; anchor: HTMLElement; left: number; top: number };
// What a drag handle gets (native drag and drop: the browser draws the copy that follows the mouse)
type DragHandle = { draggable: true; onDragStart: (e: DragEvent<HTMLElement>) => void; onDragEnd: () => void };
// Shared by every list and group of the popup
type Ctx = {
  byId: Map<string, FieldSummary>;
  people: Collaborator[];
  drop: Drop | null;
  openDrop: (nodeId: string, part: Part, button: HTMLElement) => void;
  replace: (c: FilterCondition) => void;
  remove: (id: string) => void;
  reorder: (parentId: string, from: number, to: number) => void;
};

const NO_PEOPLE: Collaborator[] = [];
// randomUUID only exists on https / localhost, so ids come from getRandomValues (like lesson 42's options)
const newId = (prefix: string) =>
  prefix + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

function blankCondition(field: FieldSummary): FilterCondition {
  const operator = filterOperators(field.type)[0];
  return { id: newId('flt'), fieldId: field.id, operator, value: newFilterValue(filterValueKind(field.type, operator)) };
}

// A new group starts empty (measured) with the other and/or than its parent (seen once on airtable.com: "and" outside,
// "Any of the following" inside)
const newGroup = (parent: FilterConjunction): FilterGroup => ({
  id: newId('flg'),
  type: 'group',
  conjunction: parent === 'and' ? 'or' : 'and',
  conditions: [],
});

// A typed value survives a change of field or operator when its box stays the same kind (ours)
const KEEPS_VALUE: FilterValueKind[] = ['text', 'number', 'date', 'within', 'checkbox'];
// Switching between a user / single select and a multiple select keeps the meaning (measured: "is" became "is exactly")
const OP_SWAP: Partial<Record<FilterOperator, FilterOperator>> = {
  is: 'isExactly',
  isAnyOf: 'hasAnyOf',
  isNoneOf: 'hasNoneOf',
  isExactly: 'is',
  hasAnyOf: 'isAnyOf',
  hasAllOf: 'isAnyOf',
  hasNoneOf: 'isNoneOf',
};

function retarget(c: FilterCondition, from: FieldSummary, to: FieldSummary, wanted: FilterOperator): FilterCondition {
  const ops = filterOperators(to.type);
  const swapped = OP_SWAP[wanted];
  const operator = ops.includes(wanted) ? wanted : swapped && ops.includes(swapped) ? swapped : ops[0];
  const before = filterValueKind(from.type, c.operator);
  const after = filterValueKind(to.type, operator);
  let value = before === after && (from.id === to.id || KEEPS_VALUE.includes(after)) ? c.value : newFilterValue(after);
  if (from.id === to.id) {
    // "is" ↔ "is any of" on the same field: one option becomes a list of one, and back
    if ((after === 'choices' || after === 'users') && typeof c.value === 'string') value = [c.value];
    if ((after === 'choice' || after === 'user') && Array.isArray(c.value)) value = c.value[0] ?? null;
  }
  return { ...c, fieldId: to.id, operator, value };
}

// The value box's width (measured: 140 for text / number / checkbox / empty, 250 for select / user / date)
const VALUE_WIDTH: Record<FilterValueKind, number> = {
  none: 140, text: 140, number: 140, checkbox: 140,
  choice: 250, choices: 250, user: 250, users: 250, date: 250, within: 250,
};

// The rows' width (measured): the widest condition box (field 125 + operator 125 + value) + 10.5rem, + 5.75rem for
// every level of groups
function rowsWidth(nodes: FilterNode[], byId: Map<string, FieldSummary>): string {
  let widest = 0;
  const walk = (list: FilterNode[]) => {
    for (const n of list) {
      if (isGroup(n)) walk(n.conditions);
      else {
        const field = byId.get(n.fieldId);
        if (field) widest = Math.max(widest, 250 + VALUE_WIDTH[filterValueKind(field.type, n.operator)]);
      }
    }
  };
  walk(nodes);
  const levels = filterSize(nodes).depth - 1;
  return `calc(${widest || 390}px + ${10.5 + 5.75 * levels}rem)`;
}

// ---- Filter (lessons 47a/47b, measured: scratchpad base29/ + base30/). Empty: 327.5 wide, "No filter conditions are
// applied". With conditions: as wide as its rows (right edge fixed), "In this view, show records", then the tree:
// conditions and groups (a grey box with its own and/or, + menu, trash, drag). Every change saves the whole tree
// (text and numbers 300 ms after the last key, ours). Focus starts on "Add condition" (measured).
export function FilterPopover({
  tableId,
  fields,
  filters,
  onChange,
  canCopy = false,
  ...common
}: Common & {
  tableId: string;
  canCopy?: boolean; // the table has another view: "Copy from another view" shows (decorative)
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
      className={`filter-pop${has ? ' has-conditions' : ''}${canCopy ? ' has-copy' : ''}`}
      label="Filter"
      focus=".filter-pop__add"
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
        {/* airtable.com (user's screenshot, 2026-12-30): only when the table has another view. Ours: decorative */}
        {canCopy && (
          <>
            <span className="filter-pop__gap" aria-hidden="true" />
            <button type="button" className="filter-pop__copy">
              Copy from another view
            </button>
          </>
        )}
      </div>
      {renderDrop()}
    </Popover>
  );
}

type DragState = { from: number; to: number; tops: number[]; sizes: number[] };

// One list of the tree (the top list or a group's). Each row: the lead ("Where" / and-or button / the word), then a
// condition box or a group box. Drag and drop works inside ONE list (ours: airtable.com also drops into groups).
// While dragging, the dragged row waits at .4 in the place it will land and the others slide (transform .2s,
// measured); the browser draws the copy that follows the mouse.
function FilterList({
  nodes,
  conjunction,
  parentId,
  prefix,
  ctx,
}: {
  nodes: FilterNode[];
  conjunction: FilterConjunction;
  parentId: string;
  prefix: string; // "2." inside group 2 (aria labels "Remove item 2.1", measured)
  ctx: Ctx;
}) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);

  function handle(i: number): DragHandle {
    return {
      draggable: true,
      onDragStart: (e) => {
        const row = rowRefs.current[i];
        if (!row) return;
        e.stopPropagation(); // the list of an outer group must not think the drag is its own
        const box = row.getBoundingClientRect();
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', nodes[i].id); // Firefox starts no drag without data
        e.dataTransfer.setDragImage(row, e.clientX - box.left, e.clientY - box.top); // the whole row follows the mouse
        const boxes = nodes.map((_, j) => rowRefs.current[j]?.getBoundingClientRect());
        const next = { from: i, to: i, tops: boxes.map((b) => b?.top ?? 0), sizes: boxes.map((b) => b?.height ?? 0) };
        // one frame later: the browser has taken its picture of the row by then (before it turns .4)
        requestAnimationFrame(() => setDrag(next));
      },
      onDragEnd: () => setDrag(null),
    };
  }

  // Where the row would land: past how many other rows' middles the mouse is (their places from the drag start)
  function onDragOver(e: DragEvent<HTMLDivElement>) {
    if (!drag) return; // another list's drag: let it bubble to that list
    e.preventDefault(); // = "you may drop here"
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    let to = 0;
    drag.tops.forEach((top, j) => {
      if (j !== drag.from && e.clientY > top + drag.sizes[j] / 2) to += 1;
    });
    if (to !== drag.to) setDrag({ ...drag, to });
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    if (drag.to !== drag.from) ctx.reorder(parentId, drag.from, drag.to);
    setDrag(null); // the transition goes in the same render, so the rows don't slide back
  }

  // Each row's slide while dragging. Python comparison: the same index sums as list.insert(to, list.pop(from)).
  function shift(j: number): CSSProperties | undefined {
    if (!drag) return undefined;
    const { from, to, sizes } = drag;
    if (j === from) {
      let dy = 0;
      if (to > from) for (let k = from + 1; k <= to; k++) dy += sizes[k];
      else for (let k = to; k < from; k++) dy -= sizes[k];
      return { transform: `translateY(${dy}px)`, opacity: 0.4, zIndex: 1 };
    }
    if (from < j && j <= to) return { transform: `translateY(${-sizes[from]}px)` };
    if (to <= j && j < from) return { transform: `translateY(${sizes[from]}px)` };
    return { transform: 'translateY(0)' };
  }

  return (
    <div className={`filter-list${drag ? ' is-dragging' : ''}`} onDragOver={onDragOver} onDrop={onDrop}>
      {nodes.map((node, i) => {
        const label = `${prefix}${i + 1}`;
        return (
          <div
            key={node.id}
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            className={`filter-row${isGroup(node) ? ' is-group' : ''}`}
            style={shift(i)}
          >
            <RowLead
              index={i}
              conjunction={conjunction}
              open={ctx.drop?.nodeId === parentId && ctx.drop.part === 'conj'}
              onOpen={(button) => ctx.openDrop(parentId, 'conj', button)}
            />
            {isGroup(node) ? (
              <GroupBox group={node} label={label} ctx={ctx} handle={handle(i)} />
            ) : (
              <ConditionBox condition={node} label={label} ctx={ctx} handle={handle(i)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// "Where" on the first row, the and/or button on the second, the word after that (one and/or for the whole list)
function RowLead({
  index,
  conjunction,
  open,
  onOpen,
}: {
  index: number;
  conjunction: FilterConjunction;
  open: boolean;
  onOpen: (button: HTMLElement) => void;
}) {
  return (
    <div className="filter-row__lead">
      {index === 0 ? (
        <span className="filter-row__where">Where</span>
      ) : index === 1 ? (
        <button
          type="button"
          className="filter-row__conj"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={(e) => onOpen(e.currentTarget)}
        >
          {conjunction}
          <AppIcon name="ChevronDown" size={16} />
        </button>
      ) : (
        <span className="filter-row__where">{conjunction}</span>
      )}
    </div>
  );
}

// A group (measured): grey box, head "Any of the following are true…" ("All…" for and: ours) or, while empty, "Drag
// conditions here to add them to this group"; + (menu: Add condition / Add condition group), trash, drag; then its
// own list, whose rows get their own lead
function GroupBox({ group, label, ctx, handle }: { group: FilterGroup; label: string; ctx: Ctx; handle: DragHandle }) {
  const empty = group.conditions.length === 0;
  const open = ctx.drop?.nodeId === group.id && ctx.drop.part === 'add';
  return (
    <div className="filter-group">
      <div className="filter-group__head">
        <span className="filter-group__title">
          {empty
            ? 'Drag conditions here to add them to this group'
            : group.conjunction === 'or'
              ? 'Any of the following are true…'
              : 'All of the following are true…'}
        </span>
        <div className="filter-group__tools">
          <button
            type="button"
            className="filter-group__add"
            aria-label={`add conditions and subgroups to condition group ${label}`}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={(e) => ctx.openDrop(group.id, 'add', e.currentTarget)}
          >
            <AppIcon name="Plus" size={16} />
          </button>
          <button
            type="button"
            className="filter-cond__icon"
            aria-label={`Remove item ${label}`}
            onClick={() => ctx.remove(group.id)}
          >
            <AppIcon name="Trash" size={16} />
          </button>
          <div className="filter-cond__icon is-drag" role="button" tabIndex={0} aria-label={`Reorder group ${label}`} {...handle}>
            <AppIcon name="DotsSixVertical" size={16} />
          </div>
        </div>
      </div>
      {!empty && (
        <FilterList
          nodes={group.conditions}
          conjunction={group.conjunction}
          parentId={group.id}
          prefix={`${label}.`}
          ctx={ctx}
        />
      )}
    </div>
  );
}

// One condition's box: field, operator (checkbox: a plain "is", measured), value, trash, drag
function ConditionBox({
  condition,
  label,
  ctx,
  handle,
}: {
  condition: FilterCondition;
  label: string;
  ctx: Ctx;
  handle: DragHandle;
}) {
  const field = ctx.byId.get(condition.fieldId);
  if (!field) return null;
  const kind = filterValueKind(field.type, condition.operator);
  const open = ctx.drop?.nodeId === condition.id ? ctx.drop.part : null;
  return (
    <div className="filter-cond">
      <button
        type="button"
        className="filter-cond__pick"
        aria-haspopup="listbox"
        aria-expanded={open === 'field'}
        onClick={(e) => ctx.openDrop(condition.id, 'field', e.currentTarget)}
      >
        <span className="filter-cond__text">{field.name}</span>
        <AppIcon name="ChevronDown" size={16} />
      </button>
      {field.type === 'checkbox' ? (
        <span className="filter-cond__fixed">is</span>
      ) : (
        <button
          type="button"
          className="filter-cond__pick"
          aria-haspopup="listbox"
          aria-expanded={open === 'operator'}
          onClick={(e) => ctx.openDrop(condition.id, 'operator', e.currentTarget)}
        >
          <span className="filter-cond__text">{FILTER_OPERATOR_LABEL[condition.operator]}</span>
          <AppIcon name="ChevronDown" size={16} />
        </button>
      )}
      {/* key: another field or kind = a fresh box with the new value (an input keeps its own typed text) */}
      <ValueBox
        key={`${field.id}:${kind}`}
        kind={kind}
        field={field}
        value={condition.value}
        people={ctx.people}
        open={open}
        onOpen={(part, button) => ctx.openDrop(condition.id, part, button)}
        onValue={(value) => ctx.replace({ ...condition, value })}
      />
      <button
        type="button"
        className="filter-cond__icon"
        aria-label={`Remove item ${label}`}
        onClick={() => ctx.remove(condition.id)}
      >
        <AppIcon name="Trash" size={16} />
      </button>
      <div className="filter-cond__icon is-drag" role="button" tabIndex={0} aria-label={`Reorder item ${label}`} {...handle}>
        <AppIcon name="DotsSixVertical" size={16} />
      </div>
    </div>
  );
}

function ValueBox({
  kind,
  field,
  value,
  people,
  open,
  onOpen,
  onValue,
}: {
  kind: FilterValueKind;
  field: FieldSummary;
  value: Value;
  people: Collaborator[];
  open: Part | null;
  onOpen: (part: Part, button: HTMLElement) => void;
  onValue: (value: Value) => void;
}) {
  switch (kind) {
    case 'none':
      return <div className="filter-cond__value" />; // "is empty": an empty 140 box (measured)
    case 'text':
      return (
        <div className="filter-cond__value">
          <DebouncedInput
            className="filter-cond__input"
            aria-label="Filter comparison value"
            placeholder="Enter a value"
            initial={typeof value === 'string' ? value : ''}
            onCommit={(text) => onValue(text === '' ? null : text)}
          />
        </div>
      );
    case 'number':
      return (
        <div className="filter-cond__value">
          <DebouncedInput
            className="filter-cond__input"
            aria-label="Number field"
            inputMode="decimal"
            allow={/^-?\d*\.?\d*$/}
            initial={typeof value === 'number' ? String(value) : ''}
            onCommit={(text) => {
              const n = Number(text);
              onValue(text.trim() === '' || !Number.isFinite(n) ? null : n); // "-" or "." alone = nothing yet
            }}
          />
        </div>
      );
    case 'checkbox':
      return (
        <div className="filter-cond__value">
          <button
            type="button"
            role="checkbox"
            aria-checked={value === true}
            aria-label={`${field.name} is ${value === true ? 'checked' : 'unchecked'}`}
            className="filter-cond__check"
            onClick={() => onValue(value !== true)}
          >
            {value === true && <AppIcon name="CheckBold" size={12} />}
          </button>
        </div>
      );
    case 'date':
    case 'within':
      return field.type === 'date' || field.type === 'createdTime' ? (
        <DateValue
          field={field}
          kind={kind}
          value={value}
          open={open === 'mode'}
          onOpen={(button) => onOpen('mode', button)}
          onValue={onValue}
        />
      ) : null;
    default:
      return (
        <ValueButton
          field={field}
          value={value}
          people={people}
          open={open === 'value'}
          onOpen={(button) => onOpen('value', button)}
        />
      );
  }
}

// Lesson 47b, a date value (measured): the mode button ("exact date" 99, "number of days ago" 144 + a 70 box for the
// number), the date box for "exact date", the time zone ("+07") at the end
function DateValue({
  field,
  kind,
  value,
  open,
  onOpen,
  onValue,
}: {
  field: DateField;
  kind: FilterValueKind;
  value: Value;
  open: boolean;
  onOpen: (button: HTMLElement) => void;
  onValue: (value: Value) => void;
}) {
  const df: DateFilter = asDateFilter(value) ?? { mode: kind === 'within' ? 'pastWeek' : 'exactDate' };
  const days = modeNeedsDays(df.mode);
  const modeClass = df.mode === 'exactDate' ? '' : days ? ' is-days' : ' is-relative';
  return (
    <div className="filter-cond__value is-wide">
      <button
        type="button"
        className={`filter-cond__mode${modeClass}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => onOpen(e.currentTarget)}
      >
        <span className="filter-cond__text">{DATE_MODE_LABEL[df.mode]}</span>
        <AppIcon name="ChevronDown" size={16} />
      </button>
      {df.mode === 'exactDate' && (
        <ExactDay
          field={field}
          day={df.date}
          onDay={(date) => onValue(date ? { mode: 'exactDate', date } : { mode: 'exactDate' })}
        />
      )}
      {days && (
        <span className="filter-cond__days">
          <DebouncedInput
            key={df.mode}
            className="filter-cond__input"
            aria-label="Number of days"
            inputMode="numeric"
            allow={/^\d{0,5}$/}
            initial={df.days === undefined ? '' : String(df.days)}
            onCommit={(text) =>
              onValue(text === '' ? { mode: df.mode } : { mode: df.mode, days: Math.min(Number(text), FILTER_DAYS_MAX) })
            }
          />
        </span>
      )}
      <span className="filter-cond__zone">{zoneLabel(new Date())}</span>
    </div>
  );
}

// "exact date": the day typed in the field's own format, read on Enter or when the box loses focus (unreadable text
// goes back to the saved day)
function ExactDay({
  field,
  day,
  onDay,
}: {
  field: DateField;
  day: string | undefined;
  onDay: (day: string | undefined) => void;
}) {
  const format: DateFormat = field.options.dateFormat;
  const shown = (d: string | undefined) => {
    const date = cellDate(d);
    return date ? formatDay(date, format) : '';
  };
  const [text, setText] = useState(() => shown(day));

  function commit() {
    if (!text.trim()) {
      if (day !== undefined) onDay(undefined);
      return;
    }
    const date = parseDay(text, format);
    if (!date) return setText(shown(day));
    setText(formatDay(date, format));
    if (isoDay(date) !== day) onDay(isoDay(date));
  }

  return (
    <input
      className="filter-cond__input"
      aria-label="Filter comparison value"
      placeholder="Enter a date"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

// Select / user value: the whole 250 box is one button showing the picked pills (or the grey placeholder)
function ValueButton({
  field,
  value,
  people,
  open,
  onOpen,
}: {
  field: FieldSummary;
  value: Value;
  people: Collaborator[];
  open: boolean;
  onOpen: (button: HTMLElement) => void;
}) {
  const ids = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  let chosen: ReactNode[] = [];
  if (field.type === 'singleSelect' || field.type === 'multipleSelects') {
    chosen = ids.flatMap((id) => {
      const choice = field.options.choices.find((c) => c.id === id);
      return choice ? [<ChoicePill key={id} choice={choice} />] : [];
    });
  } else {
    chosen = ids.flatMap((id) => {
      const person = people.find((p) => p.id === id);
      return person
        ? [
            <span key={id} className="filter-cond__user">
              <UserAvatar user={person} size={20} />
              {person.name}
            </span>,
          ]
        : [];
    });
  }
  return (
    <div className="filter-cond__value is-wide">
      <button
        type="button"
        className="filter-cond__value-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => onOpen(e.currentTarget)}
      >
        {chosen.length ? (
          <span className="filter-cond__pills">{chosen}</span>
        ) : (
          <span className="filter-cond__placeholder">
            {field.type === 'singleCollaborator' ? 'Select a user' : 'Select an option'}
          </span>
        )}
        <AppIcon name="ChevronDown" size={16} />
      </button>
    </div>
  );
}

// A text box that saves 300 ms after the last key (ours), at once when it loses focus, and when it goes away
// (the popup closed mid-typing). saved = what the view has now, so nothing is saved twice.
// Python comparison: a debounce decorator around save(), plus a final flush.
function DebouncedInput({
  initial,
  allow,
  onCommit,
  ...props
}: {
  initial: string;
  allow?: RegExp; // letters that don't match are ignored (numbers)
  onCommit: (text: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur'>) {
  const [text, setText] = useState(initial);
  const settled = useDebouncedValue(text, 300);
  const saved = useRef(initial);
  const latest = useRef({ text, onCommit });
  useEffect(() => {
    latest.current = { text, onCommit };
  });

  useEffect(() => {
    if (settled === saved.current) return;
    saved.current = settled;
    latest.current.onCommit(settled);
  }, [settled]);

  useEffect(
    () => () => {
      const last = latest.current;
      if (last.text !== saved.current) last.onCommit(last.text);
    },
    [],
  );

  return (
    <input
      {...props}
      value={text}
      onChange={(e) => {
        if (!allow || allow.test(e.target.value)) setText(e.target.value);
      }}
      onBlur={() => {
        if (text === saved.current) return;
        saved.current = text;
        onCommit(text);
      }}
    />
  );
}

// A press outside the dropdown closes it; on its own button the button does that
function useOutsideClose(ref: RefObject<HTMLElement | null>, anchor: HTMLElement, onClose: (refocus: boolean) => void) {
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      onClose(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [ref, anchor, onClose]);
}

// Lesson 47b: the group's + menu (measured: 174 wide, 8 under the +, items 34). ↑↓ Enter Esc like our other menus
// (ours: the menu takes the keys when it opens).
function AddMenu({
  at,
  anchor,
  canGroup,
  onPick,
  onClose,
}: {
  at: { left: number; top: number };
  anchor: HTMLElement;
  canGroup: boolean;
  onPick: (what: 'condition' | 'group') => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const items: ('condition' | 'group')[] = canGroup ? ['condition', 'group'] : ['condition'];
  useOutsideClose(ref, anchor, onClose);
  useEffect(() => {
    listRef.current?.focus();
  }, []);

  function pick(what: 'condition' | 'group') {
    onPick(what);
    onClose(true);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : items.length - 1;
      setActive((a) => (a + step) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(items[Math.min(active, items.length - 1)]);
    } else if (e.key === 'Escape') {
      e.preventDefault(); // usePopup then keeps the Filter popup open
      onClose(true);
    }
  }

  return (
    <div ref={ref} className="filter-add" style={{ left: at.left, top: at.top }}>
      <ul ref={listRef} className="filter-add__list" role="menu" tabIndex={-1} onKeyDown={onKeyDown}>
        {items.map((what, i) => (
          <li
            key={what}
            role="menuitem"
            className={`filter-add__item${i === active ? ' is-active' : ''}`}
            onMouseMove={() => setActive(i)}
            onClick={() => pick(what)}
          >
            {what === 'group' ? 'Add condition group' : 'Add condition'}
          </li>
        ))}
      </ul>
    </div>
  );
}

type DropItem = { key: string; text: string; node: ReactNode; picked?: boolean };

// A list under a condition's box (measured: padding 12, r 3, medium shadow, "Find ..." box + line, rows 35).
// Typing filters, ↑↓ move, Enter picks, Esc closes ONLY the list (preventDefault: usePopup then keeps the popup
// open) and puts focus back on its button.
function FilterDrop({
  at,
  width,
  anchor,
  placeholder,
  items,
  keepOpen = false,
  onPick,
  onClose,
}: {
  at: { left: number; top: number };
  width: number;
  anchor: HTMLElement;
  placeholder?: string; // none = no search box (and / or)
  items: DropItem[];
  keepOpen?: boolean;
  onPick: (key: string) => void;
  onClose: (refocus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((i) => i.text.toLowerCase().includes(q)) : items;
  useOutsideClose(ref, anchor, onClose);

  useEffect(() => {
    if (!placeholder) listRef.current?.focus(); // without a search box the list takes the keys
  }, [placeholder]);

  function pick(key: string) {
    onPick(key);
    if (!keepOpen) onClose(true);
  }

  function onKeyDown(e: KeyboardEvent) {
    const key = e.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      const n = shown.length;
      if (n) setActive((a) => (key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n));
    } else if (key === 'Enter') {
      e.preventDefault();
      const item = shown[Math.min(active, shown.length - 1)];
      if (item) pick(item.key);
    } else if (key === 'Escape') {
      e.preventDefault();
      onClose(true);
    }
  }

  return (
    <div ref={ref} className="filter-drop" style={{ left: at.left, top: at.top, width }} onKeyDown={onKeyDown}>
      {placeholder && (
        <>
          <input
            className="filter-drop__input"
            autoFocus
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
          />
          <hr className="filter-drop__line" />
        </>
      )}
      <ul ref={listRef} className="filter-drop__list" role="listbox" tabIndex={-1}>
        {shown.map((item, i) => (
          <li
            key={item.key}
            role="option"
            aria-selected={i === active}
            className={`filter-drop__option${i === active ? ' is-active' : ''}`}
            onMouseMove={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()} // keep the focus in the search box
            onClick={() => pick(item.key)}
          >
            {item.node}
            {item.picked && <AppIcon name="Check" size={16} className="filter-drop__check" />}
          </li>
        ))}
        {shown.length === 0 && <li className="filter-drop__none">No results</li>}
      </ul>
    </div>
  );
}