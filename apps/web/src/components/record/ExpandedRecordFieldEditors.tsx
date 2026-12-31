'use client';

// One field's editor in the expanded record (lesson 50, split out of ExpandedRecord.tsx; the list view uses it too):
// FieldEditor picks the box by field type (text / number inputs below, long text = MentionTextArea, checkbox, and the
// grid's popup editors for selects / users / dates / attachments).
import { useState } from 'react';
import { formatNumber, type Collaborator, type FieldSummary, type RecordRow } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { fitsTyping } from '@/components/cell-editors/CellEditor';
import { DateCellEditor } from '@/components/cell-editors/DateCellEditor';
import { GridCell } from '@/components/grid/GridCell';
import { MentionTextArea } from './MentionTextArea';
import { MultiSelectCell } from '@/components/cell-editors/MultiSelectCellEditor';
import { SelectCellEditor } from '@/components/cell-editors/SelectCellEditor';
import { UserCellEditor } from '@/components/cell-editors/UserCellEditor';

// Lesson 50: the expanded record (measured, scratchpad base34/). A window over the grid with ONE record: every shown
// field top to bottom (the primary one big at the top), each with a full-size editor. Opened by the row's ↗, Space
// on a cell, or the record menu's "Expand record"; closed by ×, Esc or a click beside it.
// - The record comes from the grid's cached page for its row (no new API route). While that page loads (the arrows
//   can step onto a row that was never drawn) skeletons show: the tutor's skeleton loading.
// - `held` keeps the record by its id: an edit that filters it out of the view (lesson 47) doesn't swap the window
//   to whatever row slides into its place.
// - Select / user / date / multiple select reuse the grid's own editors: they place their lists under the nearest
//   [role="gridcell"], so each of those boxes says it is one.
// Decorative (user's scope): the comments panel and its toggle, Copy record URL, and every ⋯ item except Delete.
export const TEXT_TYPES = new Set<FieldSummary['type']>(['singleLineText', 'email', 'url', 'phoneNumber']);

// The editor for one field, by type. Lesson 51: the List view's cells reuse it (exported); autoFocus = the text
// boxes get the focus when they appear (a click on a list cell starts typing at once).
export function FieldEditor({
  tableId,
  field,
  record,
  people,
  open,
  onOpen,
  onClose,
  onSave,
  onAddChoice,
  onAttach,
  onInvite,
  autoFocus = false,
}: {
  tableId: string;
  field: FieldSummary;
  record: RecordRow;
  people: Collaborator[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSave: (value: unknown) => void;
  onAddChoice: (name: string) => void;
  onAttach: () => void;
  onInvite: () => void;
  autoFocus?: boolean;
}) {
  const value = field.type === 'createdTime' ? record.createdAt : (record.cells[field.id] ?? null);
  switch (field.type) {
    case 'singleLineText':
    case 'email':
    case 'url':
    case 'phoneNumber':
      return (
        <TextInput className="record-field__input" label={field.name} value={value} autoFocus={autoFocus} onSave={onSave} />
      );
    case 'multilineText':
      return (
        <div className="record-field__long">
          <MentionTextArea
            className="record-field__input"
            autoFocus={autoFocus}
            label={field.name}
            value={value}
            people={people}
            onSave={onSave}
            onInvite={onInvite}
          />
        </div>
      );
    case 'number':
      return <NumberInput field={field} value={value} autoFocus={autoFocus} onSave={onSave} />;
    case 'checkbox':
      return (
        <button
          type="button"
          role="checkbox"
          aria-checked={value === true}
          aria-label={field.name}
          className="record-field__check"
          onClick={() => onSave(value === true ? null : true)}
        >
          {value === true && <GridCell tableId={tableId} field={field} value={value} />}
        </button>
      );
    case 'aiText':
    case 'createdTime':
      return (
        <div className="record-field__box is-readonly">
          <GridCell tableId={tableId} field={field} value={value} />
        </div>
      );
    case 'multipleAttachments':
      return (
        <div className="record-field__box" role="gridcell" aria-label={field.name}>
          <GridCell tableId={tableId} field={field} value={value} />
          <button type="button" className="record-field__attach" onClick={onAttach}>
            Attach files
          </button>
        </div>
      );
  }
  // The ones with a list or a calendar: a box showing the value; Enter / Space / a click opens the grid's editor in it
  let editor: React.ReactNode = null;
  if (open) {
    if (field.type === 'singleSelect') {
      editor = (
        <SelectCellEditor field={field} value={value} startText="" onSave={onSave} onAddChoice={onAddChoice} onClose={onClose} />
      );
    } else if (field.type === 'multipleSelects') {
      editor = (
        <MultiSelectCell
          field={field}
          value={value}
          open
          startText=""
          onOpen={onOpen}
          onSave={onSave}
          onAddChoice={onAddChoice}
          onClose={onClose}
        />
      );
    } else if (field.type === 'singleCollaborator') {
      editor = (
        <UserCellEditor
          field={field}
          value={value}
          people={people}
          startText=""
          onSave={onSave}
          onInvite={onInvite}
          onClose={onClose}
        />
      );
    } else if (field.type === 'date') {
      editor = <DateCellEditor field={field} value={value} startText={null} onSave={onSave} onClose={() => onClose()} />;
    }
  }
  return (
    <div
      role="gridcell"
      tabIndex={open ? -1 : 0}
      aria-label={field.name}
      className="record-field__box"
      onClick={() => {
        if (!open) onOpen();
      }}
      onKeyDown={(e) => {
        if (!open && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      {editor ?? (
        <>
          <GridCell tableId={tableId} field={field} value={value} />
          {field.type !== 'date' && <AppIcon name="ChevronDown" size={16} className="record-field__chevron" />}
        </>
      )}
    </div>
  );
}

// A text box that saves on blur (and on Enter, unless enterSaves is false: long text). draft = what is typed;
// when the cell changes from elsewhere (an undo, another save) the box follows it.
export function TextInput({
  className,
  label,
  value,
  area = false,
  enterSaves = true,
  autoFocus = false,
  onSave,
}: {
  className: string;
  label: string;
  value: unknown;
  area?: boolean;
  enterSaves?: boolean;
  autoFocus?: boolean;
  onSave: (value: string | null) => void;
}) {
  const text = typeof value === 'string' ? value : '';
  const [draft, setDraft] = useState(text);
  const [was, setWas] = useState(text);
  if (text !== was) {
    setWas(text);
    setDraft(text);
  }
  const props = {
    className,
    'aria-label': label,
    value: draft,
    autoFocus,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => {
      if (draft !== text) onSave(draft === '' ? null : draft);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (enterSaves && e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur(); // the blur saves
      }
    },
  };
  return area ? <textarea {...props} /> : <input {...props} />;
}

// A number: shown formatted like the grid (measured "1,234,567.000"); the plain number while typing (ours).
// Only what lesson 41's number typing allows gets in; saved on blur / Enter.
function NumberInput({
  field,
  value,
  autoFocus = false,
  onSave,
}: {
  field: Extract<FieldSummary, { type: 'number' }>;
  value: unknown;
  autoFocus?: boolean;
  onSave: (value: number | null) => void;
}) {
  const number = typeof value === 'number' ? value : null;
  const [draft, setDraft] = useState<string | null>(null); // null = not typing
  return (
    <input
      className="record-field__input"
      aria-label="Number field"
      inputMode="decimal"
      autoFocus={autoFocus}
      value={draft ?? (number === null ? '' : formatNumber(number, field.options))}
      onFocus={() => setDraft(number === null ? '' : String(number))}
      onChange={(e) => {
        if (fitsTyping(field, e.target.value)) setDraft(e.target.value);
      }}
      onBlur={() => {
        const text = (draft ?? '').trim();
        setDraft(null);
        const next = text === '' ? null : Number(text);
        if (next !== null && !Number.isFinite(next)) return; // "-" or "." alone: nothing saved
        if (next !== number) onSave(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
