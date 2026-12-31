'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { FIELD_NAME_MAX, fieldOptionsSchemas, type FieldSummary, type SelectChoice } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ConvertConfirm, skipConvertConfirm } from './ConvertConfirm';
import { FieldOptions } from './FieldOptions';
import { useAddField, useUpdateField } from '@/lib/tables/useTable';
import { usePopup } from '@/lib/hooks/usePopup';
import {
  type Kind,
  KINDS,
  AGENTS,
  DESCRIPTIONS,
  NO_AGENT_BAR,
  type Chosen,
  kindOf,
  defaultTextOf,
} from './addFieldTypeListsAndDescriptions';

// Lesson 44: with `field` the same dialog EDITS that field (a header's menu → Edit field), as on airtable.com: the
// form opens at once with its name, type and settings filled in, the button says Save, the dialog's label is
// "Field customization", and it hangs under the header cell (2px right of its left edge, 3px under it, measured).
// Picking another type and saving converts the cells; a ConvertConfirm asks first (measured, for text → select).
export function AddFieldPopup({
  tableId,
  anchorRef,
  onClose,
  field,
  onSaved,
}: {
  tableId: string;
  anchorRef: RefObject<HTMLElement | null>; // the + button (or the header cell): Esc gives it the focus back
  onClose: () => void;
  field?: FieldSummary; // lesson 44: the field to edit (none = create a new one)
  onSaved?: (before: FieldSummary) => void; // lesson 44: after a save, with the field as it was (for the undo)
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1); // the highlighted row of the list (keyboard), -1 = none
  // useState(() => ...): the function runs on the first render only (the field's values are the STARTING state)
  const [chosen, setChosen] = useState<Chosen | null>(() => (field ? kindOf(field) ?? null : null));
  const [name, setName] = useState(field?.name ?? '');
  // only what the user changed (lesson 41); an edited field starts with everything it has saved (lesson 44)
  const [options, setOptions] = useState<Record<string, unknown>>(() => (field ? { ...field.options } : {}));
  const [defaultText, setDefaultText] = useState(() => (field ? defaultTextOf(field) : '')); // the Default box
  const [confirming, setConfirming] = useState<Record<string, unknown> | null>(null); // lesson 44: the options to save
  const addField = useAddField(tableId);
  const updateField = useUpdateField(tableId);
  const saving = field ? updateField : addField; // the request this dialog sends: its pending flag and error
  usePopup({ popupRef, anchorRef, onClose });

  // Placed before the first paint (useLayoutEffect, like the record menu): under the + button, or (editing) under
  // the header cell, moved left if it would go past the window's right edge (ours)
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = field ? r.bottom + 3 : r.bottom + 2;
    const left = field ? Math.min(r.left + 2, window.innerWidth - 400 - 8) : r.right - 4 - 400;
    setPos({ top, left: Math.max(8, left), maxHeight: window.innerHeight - top - 24 });
  }, [anchorRef, field]);


  const q = query.trim().toLowerCase();
  const matches = q ? KINDS.filter((k) => k.label.toLowerCase().includes(q)) : KINDS;
  const highlighted = q && active < 0 ? 0 : active; // while searching, the first match is highlighted (measured)

   function pick(kind: Kind) {
    if (!kind.type) return; // a type we don't build
    setChosen({ ...kind, type: kind.type });
    if (!field) setName(''); // editing keeps the name (lesson 44)
    // Another type: its own settings, all at their defaults. Lesson 44: back to the field's own type = its saved ones.
    const own = field && field.type === kind.type ? field : null;
    setOptions(own ? { ...own.options } : {});
    setDefaultText(own ? defaultTextOf(own) : '');
    saving.reset(); // no error left over from an earlier try
  }
  function backToList() {
    setChosen(null);
    setQuery('');
    setActive(-1);
  }
  function create() {
    if (!chosen || saving.isPending) return;
    // The Default box → defaultValue: text as typed; a number rounded to the chosen decimals, like a cell.
    // Empty (or just "-" / ".") = no default. Lesson 44: an edited field's saved default is dropped first (the box
    // is the only source: emptying it removes the default).
    const sent: Record<string, unknown> = { ...options };
    if (chosen.type === 'singleLineText' || chosen.type === 'number') delete sent.defaultValue;
    if (chosen.type === 'singleLineText' && defaultText.trim()) sent.defaultValue = defaultText;
    if (chosen.type === 'number') {
      const n = Number(defaultText);
      const { precision } = fieldOptionsSchemas.number.parse(options);
      if (/\d/.test(defaultText) && Number.isFinite(n)) sent.defaultValue = Number(n.toFixed(precision));
    }
    // Lesson 42: options left without a name are dropped (ours), and the default with them if it was one
    if (chosen.type === 'singleSelect' || chosen.type === 'multipleSelects') {
      const choices = ((options.choices as SelectChoice[] | undefined) ?? []).filter((c) => c.name.trim());
      sent.choices = choices.map((c) => ({ ...c, name: c.name.trim() }));
      if (chosen.type === 'singleSelect') {
        if (!choices.some((c) => c.id === options.defaultValue)) delete sent.defaultValue;
      } else {
        // lesson 44b: a list default; a single select's string default (type changed in the form) is dropped
        const ids = Array.isArray(options.defaultValue)
          ? (options.defaultValue as string[]).filter((id) => choices.some((c) => c.id === id))
          : [];
        if (ids.length) sent.defaultValue = ids;
        else delete sent.defaultValue;
      }
    }
    if (!field) {
      addField.mutate({ name: name.trim(), type: chosen.type, options: sent }, { onSuccess: onClose });
      return;
    }
    // Lesson 44: a new type → ask first, unless "Don't show this message again" was ticked once
    if (chosen.type !== field.type && !skipConvertConfirm()) {
      setConfirming(sent);
      return;
    }
    save(sent);
  }
  // Lesson 44: Save (or the confirm's "Confirm change")
  function save(sent: Record<string, unknown>) {
    if (!field || !chosen) return;
    setConfirming(null);
    updateField.mutate(
      { fieldId: field.id, name: name.trim(), type: chosen.type, options: sent },
      {
        onSuccess: () => {
          onSaved?.(field);
          onClose();
        },
      },
    );
  }

  // ↑ / ↓ move the highlight (wrapping around), Enter picks it
  function onSearchKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = matches.length;
      if (!n) return;
      // Python comparison: (i + 1) % n wraps from the last row to the first; ↑ from the first (or none) → the last
      setActive(e.key === 'ArrowDown' ? (highlighted + 1) % n : highlighted <= 0 ? n - 1 : highlighted - 1);
    } else if (e.key === 'Enter' && matches[highlighted]) {
      e.preventDefault();
      pick(matches[highlighted]);
    }
  }

  const row = (kind: Kind, i: number) => (
    <button
      key={kind.label}
      type="button"
      className={i === highlighted ? 'add-field__kind is-active' : 'add-field__kind'}
      aria-disabled={kind.type ? undefined : true}
      onClick={() => pick(kind)}
      onMouseEnter={() => setActive(i)}
    >
      <AppIcon name={kind.icon} size={16} />
      <span className="add-field__kind-label">{kind.label}</span>
      {kind.more && <AppIcon name="ChevronRight" size={16} className="add-field__kind-more" />}
    </button>
  );

  // Lesson 41 fix: nothing until the place is known. Mounted hidden (visibility: hidden), the search box couldn't
  // take the focus: autoFocus runs once, when the input mounts, and a hidden input can't be focused.
  if (!pos) return null;

  return createPortal(
    <div
      ref={popupRef}
      className={chosen ? 'add-field add-field--form' : 'add-field'}
      role="dialog"
      aria-label={field ? 'Field customization' : 'Create field'}
      style={{ top: pos.top, left: pos.left, maxHeight: pos.maxHeight }}
    >
      {chosen ? (
        <>
          <div className="add-field__top">
            <input
              className="add-field__name"
              aria-label="Field name (optional)"
              placeholder="Field name (optional)"
              value={name}
              maxLength={FIELD_NAME_MAX}
              autoFocus
              // lesson 44b (measured, w060): editing opens with the name focused AND all of it selected
              onFocus={field ? (e) => e.currentTarget.select() : undefined}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') create();
              }}
            />
            <button type="button" className="add-field__type" onClick={backToList}>
              <AppIcon name={chosen.icon} size={16} />
              <span className="add-field__type-label">{chosen.label}</span>
              <AppIcon name="ChevronDown" size={16} className="add-field__type-chevron" />
            </button>
          </div>
          {DESCRIPTIONS[chosen.type] && <p className="add-field__desc">{DESCRIPTIONS[chosen.type]}</p>}
          <FieldOptions
            tableId={tableId}
            type={chosen.type}
            options={options}
            onChange={(patch) => setOptions((old) => ({ ...old, ...patch }))}
            defaultText={defaultText}
            onDefaultText={setDefaultText}
          />
          {/* lesson 44, measured (its place in airtable.com's form is under the options' switches: ours, at the end) */}
          {field && field.type !== 'singleSelect' && chosen.type === 'singleSelect' && (
            <p className="add-field__desc add-field__convert-note">
              Changing to a single select field will convert existing cell values into options. You can edit these
              options after saving
            </p>
          )}
          {/* lesson 44b: the same note for a multiple select (ours: worded like the measured one) */}
          {field && field.type !== 'multipleSelects' && chosen.type === 'multipleSelects' && (
            <p className="add-field__desc add-field__convert-note">
              Changing to a multiple select field will convert existing cell values into options. You can edit these
              options after saving
            </p>
          )}
          {saving.error && (
            <p className="add-field__error" role="alert">
              {saving.error.message}
            </p>
          )}
          <div className="add-field__footer">
            {/* decorative: a field description comes with lesson 44 (edit a field) */}
            <button type="button" className="add-field__button" aria-label="Add description">
              <AppIcon name="Plus" size={16} />
              <span>Add description</span>
            </button>
            <div className="add-field__actions">
              <button type="button" className="add-field__button" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="add-field__button add-field__create"
                disabled={saving.isPending}
                onClick={create}
              >
                {field ? 'Save' : 'Create'}
              </button>
            </div>
          </div>
          {/* decorative (field agents aren't built) */}
          {!NO_AGENT_BAR.has(chosen.type) && (
            <div className="add-field__agent">
              <span className="add-field__agent-text">
                <AppIcon name="AiAgent" size={20} className="add-field__agent-icon" />
                Automate this field with an agent
                <AppIcon name="Info" size={16} />
              </span>
              <button type="button" className="add-field__convert" aria-label="Convert to Field Agent">
                Convert
              </button>
            </div>
          )}
          {/* Lesson 44: Save with a new type asks first. Rendered INSIDE the dialog, so usePopup doesn't count
              clicks on it as "outside" (that would close the whole field dialog). */}
          {confirming && (
            <ConvertConfirm onCancel={() => setConfirming(null)} onConfirm={() => save(confirming)} />
          )}
        </>
      ) : (
        <>
          <div className="add-field__head">
            <div className="add-field__search-row">
              <label className="add-field__search">
                <AppIcon name="MagnifyingGlass" size={16} />
                <input
                  className="add-field__search-input"
                  placeholder="Find a field type"
                  aria-label="Find a field type"
                  value={query}
                  autoFocus
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(-1);
                  }}
                  onKeyDown={onSearchKey}
                />
              </label>
              {/* airtable.com links to its help page here: decorative (pages we don't build) */}
              <button type="button" className="add-field__help" aria-label="Learn more about field types">
                <AppIcon name="Question" size={16} />
              </button>
            </div>
            <hr className="add-field__line add-field__line--head" />
          </div>
          <div className="add-field__body">
            {q ? (
              <div className="add-field__kinds">
                {matches.length ? matches.map(row) : <p className="add-field__none">No field types found</p>}
              </div>
            ) : (
              <>
                <p className="add-field__section">Field agents</p>
                <div className="add-field__agents">
                  {AGENTS.map((agent) => (
                    // --agent-hover: a CSS variable the :hover rule in globals.css reads (inline styles can't do :hover)
                    <button
                      key={agent.label}
                      type="button"
                      className="add-field__agent-tile"
                      style={agent.hover ? ({ '--agent-hover': agent.hover } as React.CSSProperties) : undefined}
                    >
                      <span style={agent.color ? { color: agent.color } : undefined}>
                        <AppIcon name={agent.icon} size={16} />
                      </span>
                      <span className="add-field__agent-label">{agent.label}</span>
                    </button>
                  ))}
                </div>
                <hr className="add-field__line" />
                <p className="add-field__section">Standard fields</p>
                <div className="add-field__kinds">{KINDS.map(row)}</div>
              </>
            )}
          </div>
        </>
      )}
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}
