'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  CHECKBOX_COLORS,
  CHECKBOX_ICONS,
  CHOICE_COLOR_NAMES,
  CHOICE_COLORS,
  CHOICE_NAME_MAX,
  nextChoiceColor,
  type ChoiceColor,
  type SelectChoice,
} from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { CheckboxIcon, ChoiceList, ChoicePill } from './Choices';
import { Toggle } from './FieldOptions';

// A dropdown that lives INSIDE the field popup's box (position: fixed puts it on screen), like OptionSelect's
// list: a press or a scroll outside it (and its button) closes it; Esc is handled where it's typed.
function useDropdown(open: boolean, close: () => void, refs: RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) => refs.some((r) => r.current?.contains(target as Node));
    function onPointerDown(e: PointerEvent) {
      if (!inside(e.target)) close();
    }
    function onScroll(e: Event) {
      if (!inside(e.target)) close();
    }
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, close, refs]);
}

// Esc on a dropdown: only it closes (preventDefault tells usePopup the key was handled), its button gets the focus
function escCloses(close: () => void, button: RefObject<HTMLElement | null>) {
  return (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    close();
    button.current?.focus();
  };
}

// The place of a dropdown under its button, read before the first paint (null while closed)
// gap: px between the button and the dropdown (the Default list: 4, measured)
function useBelow(open: boolean, button: RefObject<HTMLElement | null>, width?: number, gap = 0) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const r = open ? button.current?.getBoundingClientRect() : null;
    // width: the dropdown stays inside the window (the colour palette: measured left = window edge − 560)
    if (!r) return setPos(null);
    setPos({ top: r.bottom + gap, left: width ? Math.max(0, Math.min(r.left, window.innerWidth - width)) : r.left });
  }, [open, button, width, gap]);
  return pos;
}

type CheckboxIconName = (typeof CHECKBOX_ICONS)[number];
type CheckboxColorName = (typeof CHECKBOX_COLORS)[number];

// Lesson 42: the checkbox form (measured, scratchpad base21/): "Style" = a button with the icon and a ⌄ that opens
// a 252 × 360 grid of every icon (7 across) in every colour (10 rows, green first); "Default" = a box to tick.
export function CheckboxOptions({
  options,
  onChange,
}: {
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const icon = (options.icon as CheckboxIconName | undefined) ?? 'check'; // the schema's defaults
  const color = (options.color as CheckboxColorName | undefined) ?? 'green';
  const ticked = options.defaultValue === true;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pos = useBelow(open, buttonRef);
  const [refs] = useState(() => [buttonRef, gridRef]);
  const [close] = useState(() => () => setOpen(false));
  useDropdown(open, close, refs);

  // The picked style's button gets the focus when the grid opens (ours: the keys weren't captured)
  useEffect(() => {
    if (pos) gridRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [pos]);

  return (
    <div className="field-options field-options--checkbox">
      <span className="field-options__style-label">Style</span>
      <button
        ref={buttonRef}
        type="button"
        className="field-options__style"
        aria-label="Style"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CheckboxIcon icon={icon} color={color} size={17.6} />
        <AppIcon name="ChevronDown" size={16} className="field-options__style-chevron" />
      </button>
      {open && pos && (
        <div
          ref={gridRef}
          className="checkbox-styles"
          role="radiogroup"
          aria-label="Style"
          style={pos}
          onKeyDown={escCloses(close, buttonRef)}
        >
          {CHECKBOX_COLORS.map((c) =>
            CHECKBOX_ICONS.map((i) => (
              <button
                key={`${c}-${i}`}
                type="button"
                role="radio"
                aria-checked={c === color && i === icon}
                aria-label={`${c} ${i}`}
                className="checkbox-styles__cell"
                onClick={() => {
                  onChange({ icon: i, color: c });
                  close();
                  buttonRef.current?.focus();
                }}
              >
                <CheckboxIcon icon={i} color={c} size={16} />
              </button>
            )),
          )}
        </div>
      )}
      <div className="field-options__check-default">
        <span className="field-options__small">Default</span>
        <button
          type="button"
          role="checkbox"
          aria-checked={ticked}
          aria-label="Default"
          className="field-options__check-box"
          onClick={() => onChange({ defaultValue: !ticked })}
        >
          {ticked && <CheckboxIcon icon={icon} color={color} size={16} />}
        </button>
      </div>
    </div>
  );
}

// A new option's id, made in the browser (ours): the server keeps the ids it's sent, cells point at them.
// 'sel' + 14 hex characters, like the API's. getRandomValues, not randomUUID: randomUUID exists only on https
// (or localhost) pages. Python comparison: 'sel' + secrets.token_hex(7)
export function newChoiceId() {
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  return 'sel' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// The 40 colours of an option, 10 across (measured: a 560 × 144 menu under the round token, each a pill)
function ColorPalette({
  choice,
  pos,
  menuRef,
  onPick,
  onEscape,
}: {
  choice: SelectChoice;
  pos: { top: number; left: number };
  menuRef: RefObject<HTMLUListElement | null>;
  onPick: (color: ChoiceColor) => void;
  onEscape: (e: React.KeyboardEvent) => void;
}) {
  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [menuRef]);
  return (
    <ul ref={menuRef} className="choice-colors" role="menu" aria-label="Option color" style={pos} onKeyDown={onEscape}>
      {CHOICE_COLOR_NAMES.map((color) => (
        <li key={color} role="none">
          <button
            type="button"
            role="menuitemradio"
            aria-checked={color === choice.color}
            aria-label={color}
            className="choice-colors__item"
            onClick={() => onPick(color)}
          >
            {/* ours: what the pills say wasn't captured; the option's own name */}
            <ChoicePill choice={{ name: choice.name, color }} />
          </button>
        </li>
      ))}
    </ul>
  );
}

// One option of the list: drag handle, round colour token (opens the palette), its name, ×
function ChoiceRow({
  choice,
  autoFocus,
  onChange,
  onRemove,
  onEnter,
  drag,
}: {
  choice: SelectChoice;
  autoFocus: boolean;
  onChange: (patch: Partial<SelectChoice>) => void;
  onRemove: () => void;
  onEnter: () => void;
  drag: { row: React.HTMLAttributes<HTMLElement>; handle: React.HTMLAttributes<HTMLElement> };
}) {
  const tokenRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const pos = useBelow(open, tokenRef, 560);
  const [refs] = useState(() => [tokenRef, menuRef]);
  const [close] = useState(() => () => setOpen(false));
  useDropdown(open, close, refs);
  const [bg, white] = CHOICE_COLORS[choice.color];

  return (
    <div className="choice-row" {...drag.row}>
      <span className="choice-row__handle" aria-hidden {...drag.handle}>
        <AppIcon name="DotsSixVertical" size={16} />
      </span>
      <span className="choice-row__token-wrap">
        <button
          ref={tokenRef}
          type="button"
          className="choice-row__token"
          aria-label="Option color"
          aria-haspopup="menu"
          aria-expanded={open}
          style={{ backgroundColor: bg, color: white ? 'rgb(255, 255, 255)' : undefined }}
          onClick={() => setOpen(!open)}
        >
          <AppIcon name="ChevronDown" size={16} />
        </button>
      </span>
      <input
        className="choice-row__input"
        aria-label="Select option"
        value={choice.name}
        maxLength={CHOICE_NAME_MAX}
        autoFocus={autoFocus}
        onChange={(e) => onChange({ name: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onEnter(); // ours: Enter adds the next option, like the "Add option" button
          }
        }}
      />
      <button type="button" className="choice-row__remove" aria-label="Remove option" onClick={onRemove}>
        <AppIcon name="X" size={12} />
      </button>
      {open && pos && (
        <ColorPalette
          choice={choice}
          pos={pos}
          menuRef={menuRef}
          onPick={(color) => {
            onChange({ color });
            close();
            tokenRef.current?.focus();
          }}
          onEscape={escCloses(close, tokenRef)}
        />
      )}
    </div>
  );
}

// Lesson 42: the single select form (measured, scratchpad base21/): "Options" with the "Color-code options"
// switch and "Alphabetize", a line, the options (dragged by the handle to reorder), "Add option", a line, and
// "Default": a button with the default option's pill that opens the "Find an option" list.
// Ours: the switch only changes itself (the grid always shows colours), Alphabetize sorts by name ignoring case,
// Enter in a name adds the next option, an empty name is dropped at Create (AddFieldPopup).
// Lesson 44b: `multiple` = the Multiple select form (measured, scratchpad base24/ w290-w306): the same options,
// but "Default" is a box (368x32, padding 7 8, radius 6, white, control shadow) holding the default options' pills
// and an 18x18 "+" token (radius 3, grey .05, darker on hover) that opens the list of the options not in it yet.
// Ours: picking keeps the list open (like the cell's list, measured there), the pills get a × to take one out.
export function SelectOptions({
  options,
  onChange,
  multiple = false,
}: {
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  multiple?: boolean;
}) {
  const choices = (options.choices as SelectChoice[] | undefined) ?? [];
  const defaultId = multiple ? undefined : (options.defaultValue as string | undefined);
  const defaultChoice = choices.find((c) => c.id === defaultId && c.name.trim());
  // the multiple select's default list, kept to options that still exist and have a name
  const defaultIds = multiple ? ((options.defaultValue as string[] | undefined) ?? []) : [];
  const defaultChoices = defaultIds
    .map((id) => choices.find((c) => c.id === id && c.name.trim()))
    .filter((c): c is SelectChoice => c !== undefined);
  const setDefaults = (ids: string[]) => onChange({ defaultValue: ids.length ? ids : undefined });
  const [colorCode, setColorCode] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null); // the option just added: its name box takes the focus
  const [dragging, setDragging] = useState<string | null>(null);
  const defaultRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pos = useBelow(open, defaultRef, undefined, 4);
  const [refs] = useState(() => [defaultRef, listRef]);
  const [close] = useState(() => () => setOpen(false));
  useDropdown(open, close, refs);

  const setChoices = (next: SelectChoice[]) => onChange({ choices: next });
  function add() {
    const choice = { id: newChoiceId(), name: '', color: nextChoiceColor(choices) };
    setChoices([...choices, choice]);
    setFocusId(choice.id);
  }
  // Options without a name go last (ours).
  // Python comparison: sorted(choices, key=lambda c: (not c.name.strip(), c.name.casefold()))
  const alphabetize = () =>
    setChoices(
      [...choices].sort(
        (a, b) => +!a.name.trim() - +!b.name.trim() || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      ),
    );

  // Native drag and drop, started from the handle only (the name box stays selectable with the mouse): dragging
  // over another row moves the dragged option to that row's place
  function dragProps(id: string) {
    const handle: React.HTMLAttributes<HTMLElement> = {
      draggable: true,
      onDragStart: (e) => {
        e.dataTransfer.effectAllowed = 'move';
        // the whole row is the picture that follows the mouse, not just the handle
        const row = e.currentTarget.closest('.choice-row');
        if (row) e.dataTransfer.setDragImage(row, 10, 16);
        setDragging(id);
      },
      onDragEnd: () => setDragging(null),
    };
    const row: React.HTMLAttributes<HTMLElement> = {
      onDragOver: (e) => {
        if (!dragging || dragging === id) return;
        e.preventDefault();
        const from = choices.findIndex((c) => c.id === dragging);
        const to = choices.findIndex((c) => c.id === id);
        const next = [...choices];
        next.splice(to, 0, ...next.splice(from, 1)); // Python: next.insert(to, next.pop(from))
        setChoices(next);
      },
      onDrop: (e) => e.preventDefault(),
    };
    return { row, handle };
  }

  return (
    <div className="field-options field-options--scroll field-options--select">
      <div className="select-options">
        <h2 className="field-options__heading">Options</h2>
        <div className="select-options__bar">
          <Toggle inline checked={colorCode} onChange={setColorCode}>
            Color-code options
          </Toggle>
          <button type="button" className="select-options__sort" onClick={alphabetize}>
            <AppIcon name="ArrowsDownUp" size={16} />
            Alphabetize
          </button>
        </div>
      </div>
      <hr className="select-options__line" />
      <div className="select-options__list">
        {choices.map((choice) => (
          <ChoiceRow
            key={choice.id}
            choice={choice}
            autoFocus={choice.id === focusId}
            drag={dragProps(choice.id)}
            onChange={(patch) => setChoices(choices.map((c) => (c.id === choice.id ? { ...c, ...patch } : c)))}
            onRemove={() => {
              const next = choices.filter((c) => c.id !== choice.id);
              if (multiple && defaultIds.includes(choice.id)) {
                const ids = defaultIds.filter((id) => id !== choice.id);
                onChange({ choices: next, defaultValue: ids.length ? ids : undefined }); // one patch: both at once
              } else {
                setChoices(next);
                if (choice.id === defaultId) onChange({ defaultValue: undefined });
              }
            }}
            onEnter={add}
          />
        ))}
        <button type="button" className="select-options__add" onClick={add}>
          <AppIcon name="PlusCircle" size={22} className="select-options__add-icon" />
          Add option
        </button>
      </div>
      <hr className="select-options__line" />
      <div className="select-options__default">
        <h2 className="field-options__heading">Default</h2>
        {multiple ? (
          <div className="select-options__multi-default">
            {defaultChoices.map((choice) => (
              <ChoicePill
                key={choice.id}
                choice={choice}
                onRemove={() => setDefaults(defaultIds.filter((id) => id !== choice.id))}
              />
            ))}
            <button
              ref={defaultRef}
              type="button"
              className="select-options__multi-add"
              aria-label="Add a default option"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <AppIcon name="Plus" size={16} />
            </button>
          </div>
        ) : (
        <button
          ref={defaultRef}
          type="button"
          className="select-options__default-button"
          aria-label="Default option"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {/* ours: nothing chosen = an empty button (its text wasn't captured) */}
          <span className="select-options__default-value">
            {defaultChoice && <ChoicePill choice={defaultChoice} />}
          </span>
          <AppIcon name="ChevronDown" size={16} className="select-options__default-chevron" />
        </button>
        )}
        {open && pos && multiple && (
          <div ref={listRef} className="choice-popover" style={{ ...pos, width: 240 /* ours */ }}>
            <ChoiceList
              noNone
              choices={choices.filter((c) => c.name.trim() && !defaultIds.includes(c.id))}
              allChoices={choices}
              value={null}
              onPick={(id) => id && setDefaults([...defaultIds, id])}
              onEscape={() => {
                close();
                defaultRef.current?.focus();
              }}
            />
          </div>
        )}
        {open && pos && !multiple && (
          <div
            ref={listRef}
            className="choice-popover"
            style={{ ...pos, width: defaultRef.current?.offsetWidth }}
          >
            <ChoiceList
              choices={choices.filter((c) => c.name.trim())}
              value={defaultChoice?.id ?? null}
              onPick={(id) => {
                onChange({ defaultValue: id ?? undefined });
                close();
                defaultRef.current?.focus();
              }}
              onEscape={() => {
                close();
                defaultRef.current?.focus();
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}