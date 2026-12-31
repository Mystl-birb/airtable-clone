'use client';

// The Filter popup's value boxes (split out of FilterPopover.tsx): what goes after the operator for each kind of field
// (ValueBox: text / number input, checkbox, option + user pickers), the date value (DateValue: the mode list, the exact
// day box, the number of days), the dropdown button (ValueButton) and a text box that saves after a pause.
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import {
  DATE_MODE_LABEL,
  FILTER_DAYS_MAX,
  asDateFilter,
  modeNeedsDays,
  type Collaborator,
  type DateFilter,
  type FieldSummary,
  type FilterValueKind,
} from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ChoicePill } from '@/components/fields/Choices';
import { UserAvatar } from '@/components/fields/Users';
import { cellDate, formatDay, isoDay, parseDay, zoneLabel } from '@/lib/format/dates';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import type { DateFormat, DateField, Value, Part } from './FilterConditionRowsAndGroups';

export function ValueBox({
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
