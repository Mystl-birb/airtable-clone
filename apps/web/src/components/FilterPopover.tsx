'use client';

import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  FILTER_MAX,
  FILTER_OPERATOR_LABEL,
  filterOperators,
  filterValueKind,
  newFilterValue,
  type Collaborator,
  type FieldSummary,
  type FilterCondition,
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
import { useCollaborators } from '@/lib/useRecords';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

type DateFormat = Parameters<typeof formatDay>[1];
type DateField = Extract<FieldSummary, { type: 'date' | 'createdTime' }>;
type Part = 'conj' | 'field' | 'operator' | 'value';
// The one open dropdown: which row and which of its boxes; anchor = its button (focus goes back there)
type Drop = { conditionId: string; part: Part; anchor: HTMLElement; left: number; top: number };

const NO_PEOPLE: Collaborator[] = [];
// randomUUID only exists on https / localhost, so ids come from getRandomValues (like lesson 42's options)
const newId = () =>
  'flt' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

function blankCondition(field: FieldSummary): FilterCondition {
  const operator = filterOperators(field.type)[0];
  return { id: newId(), fieldId: field.id, operator, value: newFilterValue(filterValueKind(field.type, operator)) };
}

// A typed value survives a change of field or operator when its box stays the same kind (ours)
const KEEPS_VALUE: FilterValueKind[] = ['text', 'number', 'date', 'checkbox'];

function retarget(c: FilterCondition, from: FieldSummary, to: FieldSummary, wanted: FilterOperator): FilterCondition {
  const ops = filterOperators(to.type);
  const operator = ops.includes(wanted) ? wanted : ops[0];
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

// ---- Filter (lesson 47a, measured: scratchpad base29/). Empty: 327.5 wide, "No filter conditions are applied".
// With conditions: as wide as its rows (right edge fixed), "In this view, show records", one row per condition
// (Where / and-or, field, operator, value, trash, drag). Every change saves the whole list (text and numbers 300 ms
// after the last key, ours). Focus starts on "Add condition" (measured).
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
  const conditions = filters.conditions.filter((c) => byId.has(c.fieldId)); // a field deleted just now
  const has = conditions.length > 0;

  const save = (next: FilterCondition[]) => onChange({ ...filters, conditions: next });
  const replace = (next: FilterCondition) => save(conditions.map((c) => (c.id === next.id ? next : c)));

  function add() {
    if (fields.length === 0 || conditions.length >= FILTER_MAX) return;
    save([...conditions, blankCondition(fields[0])]);
  }

  // One dropdown at a time; the same button again closes it. Measured: 4 under the button (and/or: 8), left edges lined up.
  function openDrop(conditionId: string, part: Part, button: HTMLElement) {
    if (drop?.conditionId === conditionId && drop.part === part) return setDrop(null);
    const r = button.getBoundingClientRect();
    setDrop({ conditionId, part, anchor: button, left: r.left, top: r.bottom + (part === 'conj' ? 8 : 4) });
  }

  function renderDrop() {
    if (!drop) return null;
    const close = (refocus: boolean) => {
      if (refocus) drop.anchor.focus();
      setDrop(null);
    };
    const base = { at: { left: drop.left, top: drop.top }, anchor: drop.anchor, onClose: close };
    if (drop.part === 'conj') {
      return (
        <FilterDrop
          {...base}
          width={100}
          items={(['and', 'or'] as const).map((w) => ({ key: w, text: w, node: <span>{w}</span>, picked: w === filters.conjunction }))}
          onPick={(w) => onChange({ ...filters, conjunction: w === 'or' ? 'or' : 'and' })}
        />
      );
    }
    const condition = conditions.find((c) => c.id === drop.conditionId);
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
          items={filterOperators(field.type).map((op) => ({
            key: op,
            text: FILTER_OPERATOR_LABEL[op],
            // measured on a text field: the list says "contains..." (the button "contains")
            node: <span>{FILTER_OPERATOR_LABEL[op] + (filterValueKind(field.type, op) === 'text' ? '...' : '')}</span>,
            picked: op === condition.operator,
          }))}
          onPick={(op) => replace(retarget(condition, field, field, op as FilterOperator))}
        />
      );
    }

    // the value list: options of a select, or the base's users. "is any of" lists stay open (measured on selects).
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

  return (
    <Popover
      {...common}
      className={`filter-pop${has ? ' has-conditions' : ''}`}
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
            {conditions.map((c, i) => (
              <ConditionRow
                key={c.id}
                index={i}
                condition={c}
                field={byId.get(c.fieldId)!}
                conjunction={filters.conjunction}
                people={people}
                open={drop?.conditionId === c.id ? drop.part : null}
                onOpen={(part, button) => openDrop(c.id, part, button)}
                onValue={(value) => replace({ ...c, value })}
                onRemove={() => {
                  setDrop(null);
                  save(conditions.filter((x) => x.id !== c.id));
                }}
              />
            ))}
          </div>
        </>
      ) : (
        <p className="filter-pop__empty">No filter conditions are applied</p>
      )}
      <div className="filter-pop__foot">
        <button type="button" className="filter-pop__add" onClick={add} disabled={conditions.length >= FILTER_MAX}>
          <AppIcon name="Plus" size={12} />
          Add condition
        </button>
        {/* condition groups: lesson 47b */}
        <button type="button" className="filter-pop__add filter-pop__add--group">
          <AppIcon name="Plus" size={12} />
          Add condition group
        </button>
        <button type="button" className="view-pop__help" aria-label="Learn more about advanced filtering">
          <AppIcon name="Question" size={16} />
        </button>
      </div>
      {renderDrop()}
    </Popover>
  );
}

// One condition: the lead ("Where" on the first row, the and/or button on the second, the word after that: the
// and/or is the same for the whole list), then the box: field, operator, value, trash, drag (drag works in 47b)
function ConditionRow({
  index,
  condition,
  field,
  conjunction,
  people,
  open,
  onOpen,
  onValue,
  onRemove,
}: {
  index: number;
  condition: FilterCondition;
  field: FieldSummary;
  conjunction: ViewFilters['conjunction'];
  people: Collaborator[];
  open: Part | null;
  onOpen: (part: Part, button: HTMLElement) => void;
  onValue: (value: FilterCondition['value']) => void;
  onRemove: () => void;
}) {
  const kind = filterValueKind(field.type, condition.operator);
  return (
    <div className="filter-row">
      <div className="filter-row__lead">
        {index === 0 ? (
          <span className="filter-row__where">Where</span>
        ) : index === 1 ? (
          <button
            type="button"
            className="filter-row__conj"
            aria-haspopup="listbox"
            aria-expanded={open === 'conj'}
            onClick={(e) => onOpen('conj', e.currentTarget)}
          >
            {conjunction}
            <AppIcon name="ChevronDown" size={16} />
          </button>
        ) : (
          <span className="filter-row__where">{conjunction}</span>
        )}
      </div>
      <div className="filter-cond">
        <button
          type="button"
          className="filter-cond__pick"
          aria-haspopup="listbox"
          aria-expanded={open === 'field'}
          onClick={(e) => onOpen('field', e.currentTarget)}
        >
          <span className="filter-cond__text">{field.name}</span>
          <AppIcon name="ChevronDown" size={16} />
        </button>
        {field.type === 'checkbox' ? (
          <span className="filter-cond__fixed">is</span> // measured: a checkbox has only "is", as plain text
        ) : (
          <button
            type="button"
            className="filter-cond__pick"
            aria-haspopup="listbox"
            aria-expanded={open === 'operator'}
            onClick={(e) => onOpen('operator', e.currentTarget)}
          >
            <span className="filter-cond__text">{FILTER_OPERATOR_LABEL[condition.operator]}</span>
            <AppIcon name="ChevronDown" size={16} />
          </button>
        )}
        {kind !== 'none' && (
          // key: another field or kind = a fresh box with the new value (an input keeps its own typed text)
          <ValueBox
            key={`${field.id}:${kind}`}
            kind={kind}
            field={field}
            value={condition.value}
            people={people}
            open={open === 'value'}
            onOpen={(button) => onOpen('value', button)}
            onValue={onValue}
          />
        )}
        <button type="button" className="filter-cond__icon" aria-label={`Remove item ${index + 1}`} onClick={onRemove}>
          <AppIcon name="Trash" size={16} />
        </button>
        <button type="button" className="filter-cond__icon is-drag" aria-label={`Reorder item ${index + 1}`} tabIndex={-1}>
          <AppIcon name="DotsSixVertical" size={16} />
        </button>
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
  value: FilterCondition['value'];
  people: Collaborator[];
  open: boolean;
  onOpen: (button: HTMLElement) => void;
  onValue: (value: FilterCondition['value']) => void;
}) {
  switch (kind) {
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
      return field.type === 'date' || field.type === 'createdTime' ? (
        <DateBox field={field} value={value} onValue={onValue} />
      ) : null;
    default:
      return <ValueButton field={field} value={value} people={people} open={open} onOpen={onOpen} />;
  }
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
  value: FilterCondition['value'];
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

// Date value: "exact date" (the only mode until 47b), the day typed in the field's own format (read on Enter or
// when the box loses focus; unreadable text goes back to the saved day), the time zone like airtable.com's "+07"
function DateBox({
  field,
  value,
  onValue,
}: {
  field: DateField;
  value: FilterCondition['value'];
  onValue: (value: FilterCondition['value']) => void;
}) {
  const format: DateFormat = field.options.dateFormat;
  const shown = (v: FilterCondition['value']) => {
    const day = cellDate(v);
    return day ? formatDay(day, format) : '';
  };
  const [text, setText] = useState(() => shown(value));

  function commit() {
    if (!text.trim()) {
      if (value !== null) onValue(null);
      return;
    }
    const day = parseDay(text, format);
    if (!day) return setText(shown(value));
    setText(formatDay(day, format));
    if (isoDay(day) !== value) onValue(isoDay(day));
  }

  return (
    <div className="filter-cond__value is-wide">
      <span className="filter-cond__mode">exact date</span>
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
      <span className="filter-cond__zone">{zoneLabel(new Date())}</span>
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

type DropItem = { key: string; text: string; node: ReactNode; picked?: boolean };

// A list under a condition's box (measured: padding 12, r 3, medium shadow, "Find ..." box + line, rows 35).
// Typing filters, ↑↓ move, Enter picks, Esc closes ONLY the list (preventDefault: usePopup then keeps the popup
// open) and puts focus back on its button. A press outside it closes it; on its own button the button does.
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

  useEffect(() => {
    if (!placeholder) listRef.current?.focus(); // without a search box the list takes the keys
  }, [placeholder]);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      onClose(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [anchor, onClose]);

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