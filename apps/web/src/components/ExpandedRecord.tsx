'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { formatNumber, type Collaborator, type FieldSummary, type RecordRow } from '@airtable/contract';
import { FIELD_ICON } from '@/lib/fieldIcons';
import { usePopup } from '@/lib/usePopup';
import { PAGE_SIZE, recordPageQuery, setCell, useAddChoice, type RecordQuery } from '@/lib/useRecords';
import { AppIcon, type IconName } from './AppIcon';
import { fitsTyping } from './CellEditor';
import { DateCellEditor } from './DateCellEditor';
import { GridCell } from './GridCell';
import { MentionTextArea } from './MentionTextArea';
import { MultiSelectCell } from './MultiSelectCellEditor';
import { SelectCellEditor } from './SelectCellEditor';
import { Skeleton } from './Skeleton';
import { UserCellEditor } from './UserCellEditor';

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
const TEXT_TYPES = new Set<FieldSummary['type']>(['singleLineText', 'email', 'url', 'phoneNumber']);
const OPTIONS: { icon: IconName; label: string; remove?: boolean }[] = [
  { icon: 'EnvelopeSimple', label: 'Send record…' },
  { icon: 'Copy', label: 'Duplicate record' },
  { icon: 'Printer', label: 'Print record…' },
  { icon: 'Trash', label: 'Delete record', remove: true },
];
// The comments panel shows at first (measured); hidden or shown is remembered while the page is open (ours)
let commentsShown = true;

export function ExpandedRecord({
  tableId,
  query,
  index,
  total,
  start,
  fields,
  people,
  onMove,
  onSave,
  onDelete,
  onDuplicate,
  onAttach,
  onInvite,
  onClose,
}: {
  tableId: string;
  query: RecordQuery; // the grid's sort + filter: row `index` means the same row here
  index: number; // the row's place in the view (0 = first)
  total: number;
  start: RecordRow | undefined; // the record, when it was opened from a drawn row (no skeleton then)
  fields: FieldSummary[]; // the view's shown fields, primary first
  people: Collaborator[];
  onMove: (index: number) => void; // the arrows
  onSave: (recordId: string, fieldId: string, value: unknown) => void;
  onDelete: (recordId: string) => void;
  onDuplicate: (recordId: string) => void; // ⋯ Duplicate record: a copy right under it, then the window shows it
  onAttach: (recordId: string, fieldId: string) => void;
  onInvite: () => void;
  onClose: () => void;
}) {
  const [held, setHeld] = useState<RecordRow | undefined>(start);
  const page = useQuery(recordPageQuery(tableId, Math.floor(index / PAGE_SIZE), query));
  const fresh = page.data?.records[index % PAGE_SIZE];
  // Set while rendering (React renders again at once): the first record seen at this row, then its newer copies
  if (fresh && (!held || (fresh.id === held.id && fresh !== held))) setHeld(fresh);
  const record = held;

  const addChoice = useAddChoice(tableId);
  const [openField, setOpenField] = useState<string | null>(null); // the box whose list / calendar is open
  const [menuOpen, setMenuOpen] = useState(false);
  const [comments, setComments] = useState(commentsShown);
  const [scrolled, setScrolled] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);

  // Leaving the record (close, the arrows): blur the focused box first, so its onBlur saves what was typed. A box
  // that is removed while focused never gets its blur event (lesson 47c's "I must press Enter" bug).
  function leave(then: () => void) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && dialogRef.current?.contains(active)) active.blur();
    then();
  }

  // Esc closes the window, unless a list or the ⋯ menu is open (that one closes first). Read through a ref, so the
  // listener is added once and still sees the latest state.
  const live = useRef({ busy: false, close: () => {} });
  useEffect(() => {
    live.current = { busy: openField !== null || menuOpen, close: () => leave(onClose) };
  });
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || live.current.busy) return;
      // the invite window (opened from a user box or an "@" list) sits over this one: its Esc closes only itself
      if (document.querySelector('.invite')) return;
      e.preventDefault();
      live.current.close();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  function save(fieldId: string, value: unknown) {
    if (!record) return;
    setHeld((r) => (r ? setCell(r, fieldId, value) : r)); // our copy too, in case the row leaves the view
    onSave(record.id, fieldId, value);
  }
  function addOption(fieldId: string, name: string) {
    if (!record) return;
    addChoice.mutate(
      { recordId: record.id, fieldId, name },
      { onSuccess: ({ record: next }) => setHeld((r) => (r && r.id === next.id ? next : r)) },
    );
  }

  const primary = fields.find((f) => f.isPrimary);
  const others = fields.filter((f) => !f.isPrimary);
  const title = record && primary && typeof record.cells[primary.id] === 'string' ? String(record.cells[primary.id]) : '';
  const editorFor = (field: FieldSummary) =>
    record && (
      <FieldEditor
        tableId={tableId}
        field={field}
        record={record}
        people={people}
        open={openField === field.id}
        onOpen={() => setOpenField(field.id)}
        onClose={() => setOpenField(null)}
        onSave={(value) => save(field.id, value)}
        onAddChoice={(name) => addOption(field.id, name)}
        onAttach={() => onAttach(record.id, field.id)}
        onInvite={onInvite}
      />
    );

  return createPortal(
    <div
      className="record-view__backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) leave(onClose); // beside the window, not a click inside it
      }}
    >
      <div className="record-view__layer">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Detail view dialog"
          className={comments ? 'record-view is-wide' : 'record-view'}
        >
          <div className="record-view__head">
            <div className="record-view__arrows">
              <button
                type="button"
                className="record-view__arrow"
                aria-label="Previous record"
                disabled={index <= 0}
                onClick={() => leave(() => onMove(index - 1))}
              >
                <AppIcon name="ChevronUp" size={16} />
              </button>
              <button
                type="button"
                className="record-view__arrow"
                aria-label="Next record"
                disabled={index >= total - 1}
                onClick={() => leave(() => onMove(index + 1))}
              >
                <AppIcon name="ChevronDown" size={16} />
              </button>
            </div>
            <h3 className={scrolled ? 'record-view__title is-shown' : 'record-view__title'}>{title}</h3>
            <button
              ref={moreRef}
              type="button"
              className="record-view__tool"
              aria-label="More options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <AppIcon name="Overflow" size={16} />
            </button>
            <button type="button" className="record-view__tool" aria-label="Copy record URL">
              <AppIcon name="Link" size={16} />
            </button>
            <button
              type="button"
              className="record-view__tool"
              aria-label={comments ? 'Hide comments and revision history' : 'Show comments and revision history'}
              onClick={() => {
                commentsShown = !comments;
                setComments(!comments);
              }}
            >
              <AppIcon name="Chat" size={16} />
            </button>
            <div className="record-view__divider" />
            <button
              type="button"
              className="record-view__tool record-view__close"
              aria-label="Close dialog"
              onClick={() => leave(onClose)}
            >
              <AppIcon name="X" size={16} />
            </button>
          </div>

          <div className="record-view__main">
            <div className="record-view__body" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 72)}>
              {record ? (
                <div className="record-view__inner">
                  {primary && (
                    <div className="record-primary">
                      <FieldLabel field={primary} className="record-primary__label" />
                      {primary.type === 'multilineText' ? (
                        // a long text primary: the same big 23px box, taller, with the "@" (user's screenshot)
                        <div className="record-primary__long">
                          <MentionTextArea
                            className="record-primary__input record-primary__input--long"
                            autoFocus
                            label="Text field"
                            value={record.cells[primary.id]}
                            people={people}
                            onSave={(value) => save(primary.id, value)}
                            onInvite={onInvite}
                          />
                        </div>
                      ) : TEXT_TYPES.has(primary.type) ? (
                        <TextInput
                          className="record-primary__input"
                          area
                          autoFocus // measured: the primary field has the focus when the window opens
                          label="Text field"
                          value={record.cells[primary.id]}
                          onSave={(value) => save(primary.id, value)}
                        />
                      ) : (
                        editorFor(primary)
                      )}
                    </div>
                  )}
                  <div className="record-view__line" />
                  {others.map((field) => (
                    <div key={field.id} className="record-field">
                      <div className="record-field__label">
                        <FieldLabel field={field} className="record-field__name-row" />
                      </div>
                      <div className="record-field__value">{editorFor(field)}</div>
                    </div>
                  ))}
                  <button type="button" className="record-view__add-field">
                    <AppIcon name="Plus" size={16} />
                    Add new field to this table
                  </button>
                </div>
              ) : (
                <Loading />
              )}
            </div>
            {comments && (
              <aside className="record-view__activity" aria-label="Comments and revision history">
                <div className="record-view__feed" />
                <div className="record-view__composer">
                  <div className="record-view__comment" role="textbox" aria-label="Leave a comment" aria-disabled="true">
                    Leave a comment
                  </div>
                </div>
              </aside>
            )}
          </div>
        </div>
      </div>
      {menuOpen && record && (
        <RecordOptionsMenu
          anchorRef={moreRef}
          onClose={() => setMenuOpen(false)}
          onDelete={() => onDelete(record.id)}
          onDuplicate={() => onDuplicate(record.id)}
        />
      )}
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

// A field's icon + name (+ the column-menu ⌄ on hover: decorative here)
function FieldLabel({ field, className }: { field: FieldSummary; className: string }) {
  return (
    <div className={className}>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="record-field__icon" />
      <span className="record-field__name">{field.name}</span>
      <button type="button" className="record-field__menu" aria-label={`Open ${field.name} column menu`} tabIndex={-1}>
        <AppIcon name="ChevronDown" size={16} />
      </button>
    </div>
  );
}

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
function TextInput({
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

// Grey blocks where the label and the boxes go, while the record's page loads
function Loading() {
  return (
    <div className="record-view__inner record-view__loading" aria-busy="true">
      <span className="visually-hidden">Loading…</span>
      <div className="record-primary">
        <Skeleton width={96} height={14} />
        <Skeleton height={40} />
      </div>
      <div className="record-view__line" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="record-field">
          <div className="record-field__label">
            <Skeleton width={96} height={14} />
          </div>
          <div className="record-field__value">
            <Skeleton height={32} />
          </div>
        </div>
      ))}
    </div>
  );
}

// The ⋯ menu (measured): the record menu's look, as wide as its items, right edge on the button's, 7px under it,
// first item focused. Delete record and Duplicate record do something (user's scope); Send / Print are decorative.
function RecordOptionsMenu({
  anchorRef,
  onClose,
  onDelete,
  onDuplicate,
}: {
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  usePopup({ popupRef: ref, anchorRef, onClose, itemSelector: '[role="menuitem"]' });
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 7, right: window.innerWidth - r.right });
  }, [anchorRef]);
  // nothing is drawn until the place is known, so the focus lands once it shows (lesson 41's autoFocus gotcha)
  useEffect(() => {
    if (pos) ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [pos]);
  if (!pos) return null;
  return createPortal(
    <ul ref={ref} role="menu" aria-label="Record options" className="base-menu record-options" style={pos}>
      {OPTIONS.map((item) => (
        <li key={item.label} role="none">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="base-menu__item"
            onMouseEnter={(e) => e.currentTarget.focus()}
            onClick={() => {
              onClose();
              if (item.remove) onDelete();
              else if (item.icon === 'Copy') onDuplicate();
            }}
          >
            <AppIcon name={item.icon} size={16} />
            <span className="table-menu__label">{item.label}</span>
          </button>
        </li>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}