'use client';

import { useEffect, useRef, useState } from 'react';
import type { FieldSummary } from '@airtable/contract';
import { numberTyping } from './FieldOptions';

// Lesson 35: the field types that are edited by typing. Checkboxes toggle instead (Grid.tsx); select, user,
// attachment and AI cells get their own editors in later lessons (or none: AI fills its own cells).
export const TEXT_EDITABLE = new Set<FieldSummary['type']>([
  'singleLineText',
  'multilineText',
  'phoneNumber',
  'url',
  'email',
  'number',
  'date',
]);

// A cell's value as the text the editor starts with
export function cellText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}

// Lesson 38: where the selection goes when the editor is closed by a key (undefined = it stays on the cell)
export type EditorExit = 'down' | 'right' | 'left' | undefined;

// What a number editor accepts while typing: digits, one "." and (lesson 41: only if the field allows negative
// numbers) one leading "-". Letters are ignored, as on airtable.com. Other types take anything.
export function fitsTyping(field: FieldSummary, text: string) {
  return field.type !== 'number' || numberTyping(text, field.options.allowNegative);
}

// The text typed → the value saved. Empty = null (the cell is emptied). A number is rounded to the field's
// decimals; a date must be a real yyyy-mm-dd day. Text that isn't a valid number or date keeps the old value (ours).
function toValue(field: FieldSummary, text: string, old: unknown): unknown {
  if (text.trim() === '') return null;
  if (field.type === 'number') {
    const n = Number(text);
    if (!Number.isFinite(n)) return old;
    return Number(n.toFixed(field.options.precision));
  }
  if (field.type === 'date') {
    const t = text.trim();
    const real = /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t;
    return real ? t : old; // "2025-02-30" → Date rolls it over to March 2, so the round trip catches it
  }
  return text;
}

// The editor drawn inside the selected cell: a <textarea> for long text (179 x 142, over the rows below, as on
// airtable.com), an <input> for the rest. It saves when it closes, however it closes:
// - Enter (Shift+Enter = a new line in long text, ours), Esc and Tab: save and close. Lesson 38 (measured): Enter then
//   selects the cell BELOW and Tab the cell to the right (Shift+Tab: left, ours); Esc stays. Long text: Enter stays (ours,
//   not measured);
// - a click elsewhere or a scroll of the grid (blur): save and close.
// Esc doesn't cancel: airtable.com keeps what was typed (measured, lesson 35).
// `done` makes sure it saves once: closing by keyboard moves the focus to the cell, which blurs the editor too.
export function CellEditor({
  field,
  value,
  startText,
  onSave,
  onClose,
}: {
  field: FieldSummary;
  value: unknown;
  startText: string;
  onSave: (value: unknown) => void;
  onClose: (exit: EditorExit) => void;
}) {
  const [text, setText] = useState(startText);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const done = useRef(false);

  // Focus without scrolling the grid, caret at the end (typing into a selected cell adds to its text)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  function finish(keepFocus: boolean, exit?: EditorExit) {
    if (done.current) return;
    done.current = true;
    const next = toValue(field, text, value);
    if (JSON.stringify(next) !== JSON.stringify(value ?? null)) onSave(next);
    // Python comparison: like a `finally:` that hands the keyboard back to the grid
    if (keepFocus) ref.current?.closest<HTMLElement>('[role="gridcell"]')?.focus({ preventScroll: true });
    onClose(exit);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const newLine = e.key === 'Enter' && e.shiftKey && field.type === 'multilineText';
    if (e.key === 'Enter' && !newLine) {
      e.preventDefault();
      finish(true, field.type === 'multilineText' ? undefined : 'down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      finish(true, e.shiftKey ? 'left' : 'right');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(true);
    }
  }

  function onChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const next = e.target.value;
    if (!fitsTyping(field, next)) return; // a letter (or a "-" the field doesn't allow): nothing changes
    setText(next);
  }

  // A blur because the whole window lost focus (Alt+Tab, another app) is not a click elsewhere: the editor stays
  // open, as on airtable.com, and the browser gives it the focus back when you return
  const onBlur = () => {
    if (document.hasFocus()) finish(false);
  };
  const shared = { ref, value: text, onChange, onKeyDown, onBlur, spellCheck: false };
  if (field.type === 'multilineText') {
    return <textarea {...shared} className="cell-editor cell-editor--long" aria-label={field.name} />;
  }
  return (
    <>
      <input
        {...shared}
        className={field.type === 'number' ? 'cell-editor cell-editor--number' : 'cell-editor'}
        aria-label={field.type === 'number' ? 'Number field' : field.name}
        inputMode={field.type === 'number' ? 'decimal' : undefined}
        placeholder={field.type === 'date' ? 'yyyy-mm-dd' : undefined}
      />
      {/* read by screen readers only, as on airtable.com */}
      {field.type === 'number' && (
        <span className="visually-hidden">Format: {field.options.precision ? 'Decimal' : 'Integer'}</span>
      )}
      {field.type === 'date' && <span className="visually-hidden">Date format: yyyy-mm-dd</span>}
    </>
  );
}