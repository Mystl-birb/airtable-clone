'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { FIELD_NAME_MAX, fieldOptionsSchemas, type CreatableFieldType, type SelectChoice } from '@airtable/contract';
import { AppIcon, type IconName } from './AppIcon';
import { FieldOptions } from './FieldOptions';
import { useAddField } from '@/lib/useTable';
import { usePopup } from '@/lib/usePopup';

// One row of airtable.com's "Standard fields" list (lesson 40 capture, in its order). type = the FieldType it
// creates; rows without one are field types we don't build: they look the same but do nothing (ours).
// more: "Link to another record" has a › (it opens a table list on airtable.com).
type Kind = { label: string; icon: IconName; type?: CreatableFieldType; more?: boolean };
const KINDS: Kind[] = [
  { label: 'Link to another record', icon: 'ArrowRightList', more: true },
  { label: 'Single line text', icon: 'TextAlt', type: 'singleLineText' },
  { label: 'Long text', icon: 'Paragraph', type: 'multilineText' },
  { label: 'Attachment', icon: 'File', type: 'multipleAttachments' },
  { label: 'Checkbox', icon: 'CheckSquare', type: 'checkbox' },
  { label: 'Multiple select', icon: 'Multiselect' },
  { label: 'Single select', icon: 'CaretCircleDown', type: 'singleSelect' },
  { label: 'User', icon: 'User', type: 'singleCollaborator' },
  { label: 'Date', icon: 'CalendarBlank', type: 'date' },
  { label: 'Phone number', icon: 'Phone', type: 'phoneNumber' },
  { label: 'Email', icon: 'EnvelopeSimple', type: 'email' },
  { label: 'URL', icon: 'Link', type: 'url' },
  { label: 'Number', icon: 'HashStraight', type: 'number' },
  { label: 'Currency', icon: 'CurrencyDollarSimple' },
  { label: 'Percent', icon: 'Percent' },
  { label: 'Duration', icon: 'Clock' },
  { label: 'Rating', icon: 'Star' },
  { label: 'Formula', icon: 'Formula' },
  { label: 'Rollup', icon: 'Spiral' },
  { label: 'Count', icon: 'Calculator' },
  { label: 'Lookup', icon: 'Lookup' },
  { label: 'Created time', icon: 'CalendarBlankLightning' },
  { label: 'Last modified time', icon: 'CalendarBlankLightning' },
  { label: 'Created by', icon: 'UserLightning' },
  { label: 'Last modified by', icon: 'UserLightning' },
  { label: 'Autonumber', icon: 'Autonumber' },
  { label: 'Barcode', icon: 'Barcode' },
  { label: 'Button', icon: 'Cursor' }, // its label was cut off in the dump: the Cursor icon is Airtable's Button field
];

// "Field agents" (AI fields, not built: decorative). Each icon has its own colour, read from the screenshot's pixels.
// hover = the tile's background on hover, a pale version of its colour (measured); the last two hover grey.
const AGENTS: { label: string; icon: IconName; color?: string; hover?: string }[] = [
  { label: 'Analyze attachment', icon: 'File', color: 'rgb(4, 138, 14)', hover: 'rgb(230, 252, 232)' },
  { label: 'Research companies', icon: 'Buildings', color: 'rgb(22, 110, 225)', hover: 'rgb(227, 250, 253)' },
  { label: 'Find image from web', icon: 'ImageGlobe', color: 'rgb(255, 186, 5)', hover: 'rgb(255, 246, 221)' },
  { label: 'Generate image', icon: 'Image', color: 'rgb(213, 68, 1)', hover: 'rgb(255, 236, 227)' },
  { label: 'Deep match', icon: 'ArrowRightList', color: 'rgb(1, 221, 213)', hover: 'rgb(228, 251, 251)' },
  { label: 'Generate content', icon: 'LightbulbFilament', color: 'rgb(127, 60, 239)', hover: 'rgb(252, 243, 255)' },
  { label: 'Create custom agent', icon: 'AiAgent', color: 'rgb(99, 73, 141)' },
  { label: 'Browse catalog', icon: 'SquaresFour' },
];

// The line under the type in the form: measured for these three; the other types show none until their lessons
const DESCRIPTIONS: Partial<Record<CreatableFieldType, string>> = {
  singleLineText: 'Enter text, or prefill each new cell with a default value.',
  multilineText: 'Enter multiple lines of text.', // lesson 41
  number: 'Enter a number, or prefill each new cell with a default value.',
  checkbox: 'Check or uncheck to indicate status.', // lesson 42
  singleSelect: 'Select one predefined option from a list, or prefill each new cell with a default option.',
  date: 'Enter a date (e.g. 11/12/2023) or choose one from a calendar.', // lesson 43
};
// The forms WITHOUT the "Automate this field with an agent" bar under the buttons (measured: checkbox, date; text,
// number and single select have it)
const NO_AGENT_BAR = new Set<CreatableFieldType>(['checkbox', 'date']);

// The + at the end of the header row (lesson 40), measured on airtable.com (scratchpad base19/):
// - a 400-wide dialog "Create field", 2px under the header, its right edge 4px left of the +'s right edge, as tall
//   as fits with 24px free under it (it scrolls); the search box has the focus;
// - typing filters the standard types by name (sections and agents hidden) and the first match is highlighted;
// - clicking a type turns the same dialog into a form: field name (focused), the type, a line about it,
//   Cancel / Create; Esc or a click outside closes it.
// Ours: ↑ / ↓ / Enter in the search, Enter in the name = Create, the type button goes back to the list, the error
// line. Lesson 41: the settings of single line text, long text and number (FieldOptions); lesson 42: checkbox and
// single select (ChoiceFieldOptions); lesson 43: date (DateFieldOptions).
export function AddFieldPopup({
  tableId,
  anchorRef,
  onClose,
}: {
  tableId: string;
  anchorRef: RefObject<HTMLElement | null>; // the + button: the popup hangs under it, Esc gives it the focus back
  onClose: () => void;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1); // the highlighted row of the list (keyboard), -1 = none
  const [chosen, setChosen] = useState<Kind & { type: CreatableFieldType } | null>(null);
  const [name, setName] = useState('');
  const [options, setOptions] = useState<Record<string, unknown>>({}); // only what the user changed (lesson 41)
  const [defaultText, setDefaultText] = useState(''); // the Default box, as typed
  const addField = useAddField(tableId);
  usePopup({ popupRef, anchorRef, onClose });

  // Placed from the + button's box before the first paint (useLayoutEffect, like the record menu)
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = r.bottom + 2;
    setPos({ top, left: Math.max(8, r.right - 4 - 400), maxHeight: window.innerHeight - top - 24 });
  }, [anchorRef]);

  const q = query.trim().toLowerCase();
  const matches = q ? KINDS.filter((k) => k.label.toLowerCase().includes(q)) : KINDS;
  const highlighted = q && active < 0 ? 0 : active; // while searching, the first match is highlighted (measured)

  function pick(kind: Kind) {
    if (!kind.type) return; // a type we don't build
    setChosen({ ...kind, type: kind.type });
    setName('');
    setOptions({}); // another type: its own settings, all at their defaults
    setDefaultText('');
    addField.reset(); // no error left over from an earlier try
  }
  function backToList() {
    setChosen(null);
    setQuery('');
    setActive(-1);
  }
  function create() {
    if (!chosen || addField.isPending) return;
    // The Default box → defaultValue: text as typed; a number rounded to the chosen decimals, like a cell.
    // Empty (or just "-" / ".") = no default.
    const sent: Record<string, unknown> = { ...options };
    if (chosen.type === 'singleLineText' && defaultText.trim()) sent.defaultValue = defaultText;
    if (chosen.type === 'number') {
      const n = Number(defaultText);
      const { precision } = fieldOptionsSchemas.number.parse(options);
      if (/\d/.test(defaultText) && Number.isFinite(n)) sent.defaultValue = Number(n.toFixed(precision));
    }
    // Lesson 42: options left without a name are dropped (ours), and the default with them if it was one
    if (chosen.type === 'singleSelect') {
      const choices = ((options.choices as SelectChoice[] | undefined) ?? []).filter((c) => c.name.trim());
      sent.choices = choices.map((c) => ({ ...c, name: c.name.trim() }));
      if (!choices.some((c) => c.id === options.defaultValue)) delete sent.defaultValue;
    }
    addField.mutate({ name: name.trim(), type: chosen.type, options: sent }, { onSuccess: onClose });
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
      aria-label="Create field"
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
            type={chosen.type}
            options={options}
            onChange={(patch) => setOptions((old) => ({ ...old, ...patch }))}
            defaultText={defaultText}
            onDefaultText={setDefaultText}
          />
          {addField.error && (
            <p className="add-field__error" role="alert">
              {addField.error.message}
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
                disabled={addField.isPending}
                onClick={create}
              >
                Create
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
