'use client';

// The Filter popup's tree (lessons 47a + 47b, split out of FilterPopover.tsx): the shared types and helpers (a blank
// condition, a new group, keeping the value when the field changes, the rows' width), then the list of conditions with
// drag to reorder (FilterList), the "Where / and / or" lead (RowLead), a condition group's grey box (GroupBox) and one
// condition's field + operator + value boxes (ConditionBox).
import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import {
  FILTER_OPERATOR_LABEL,
  filterOperators,
  filterSize,
  filterValueKind,
  isGroup,
  newFilterValue,
  type Collaborator,
  type FieldSummary,
  type FilterCondition,
  type FilterConjunction,
  type FilterGroup,
  type FilterNode,
  type FilterOperator,
  type FilterValueKind,
} from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { formatDay } from '@/lib/format/dates';
import { ValueBox } from './FilterValueInputs';

export type DateFormat = Parameters<typeof formatDay>[1];

export type DateField = Extract<FieldSummary, { type: 'date' | 'createdTime' }>;

export type Value = FilterCondition['value'];

export type Part = 'conj' | 'field' | 'operator' | 'value' | 'mode' | 'add';

// The one open dropdown: which node (a condition, a group, or for and/or the LIST: ROOT or a group id), which box,
// and its button (focus goes back there)
export type Drop = { nodeId: string; part: Part; anchor: HTMLElement; left: number; top: number };

// What a drag handle gets (native drag and drop: the browser draws the copy that follows the mouse)
type DragHandle = { draggable: true; onDragStart: (e: DragEvent<HTMLElement>) => void; onDragEnd: () => void };

// Shared by every list and group of the popup
export type Ctx = {
  byId: Map<string, FieldSummary>;
  people: Collaborator[];
  drop: Drop | null;
  openDrop: (nodeId: string, part: Part, button: HTMLElement) => void;
  replace: (c: FilterCondition) => void;
  remove: (id: string) => void;
  reorder: (parentId: string, from: number, to: number) => void;
};

export const NO_PEOPLE: Collaborator[] = [];

// randomUUID only exists on https / localhost, so ids come from getRandomValues (like lesson 42's options)
const newId = (prefix: string) =>
  prefix + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

export function blankCondition(field: FieldSummary): FilterCondition {
  const operator = filterOperators(field.type)[0];
  return { id: newId('flt'), fieldId: field.id, operator, value: newFilterValue(filterValueKind(field.type, operator)) };
}

// A new group starts empty (measured) with the other and/or than its parent (seen once on airtable.com: "and" outside,
// "Any of the following" inside)
export const newGroup = (parent: FilterConjunction): FilterGroup => ({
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

export function retarget(c: FilterCondition, from: FieldSummary, to: FieldSummary, wanted: FilterOperator): FilterCondition {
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
export function rowsWidth(nodes: FilterNode[], byId: Map<string, FieldSummary>): string {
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

type DragState = { from: number; to: number; tops: number[]; sizes: number[] };

// One list of the tree (the top list or a group's). Each row: the lead ("Where" / and-or button / the word), then a
// condition box or a group box. Drag and drop works inside ONE list (ours: airtable.com also drops into groups).
// While dragging, the dragged row waits at .4 in the place it will land and the others slide (transform .2s,
// measured); the browser draws the copy that follows the mouse.
export function FilterList({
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
