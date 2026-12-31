'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CURRENT_USER, fieldOptionsSchemas, type Collaborator } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { Toggle } from './FieldOptions';
import { CurrentUserToken, UserPill } from './Users';
import { useCollaborators } from '@/lib/records/useRecords';

// Lesson 44b: the User field's settings (measured, scratchpad base24/ w060 + w079):
// - "Allow adding multiple users" (off) and "Notify users with base access when they're added" (on) + a ? link;
// - a 2px .05 line, then "Default option" (11px grey) and a 36 high button "Select an option" ⌄;
// - its list ("Options"): as wide as the button, 4px under it, a search on top, a line, then 36 high rows: an empty
//   row (no default), the blue "Current user" token, then every user of the base as a pill; the row under the
//   mouse / the arrows is grey .05.
// notify is saved but sends nothing (ours: no e-mails yet). The ? link is decorative.
export function UserFieldOptions({
  tableId,
  options,
  onChange,
}: {
  tableId: string;
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const user = fieldOptionsSchemas.singleCollaborator.parse(options);
  const people = useCollaborators(tableId).data ?? [];
  return (
    <div className="user-options">
      <div className="user-options__switches">
        <Toggle inline checked={user.allowMultiple} onChange={(allowMultiple) => onChange({ allowMultiple })}>
          Allow adding multiple users
        </Toggle>
        <div className="user-options__notify">
          <Toggle inline checked={user.notify} onChange={(notify) => onChange({ notify })}>
            Notify users with base access when they&apos;re added
          </Toggle>
          <span className="field-options__help" title="Learn more about the user field">
            <AppIcon name="Question" size={16} />
          </span>
        </div>
      </div>
      <div className="user-options__default">
        <p className="user-options__small">Default option</p>
        <UserDefaultSelect
          value={user.defaultValue ?? null}
          people={people}
          onChange={(id) => onChange({ defaultValue: id ?? undefined })}
        />
      </div>
    </div>
  );
}

type Choice = { id: string | null; user?: Collaborator };

function UserDefaultSelect({
  value,
  people,
  onChange,
}: {
  value: string | null;
  people: Collaborator[];
  onChange: (id: string | null) => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const choices: Choice[] = [{ id: null }, { id: CURRENT_USER }, ...people.map((user) => ({ id: user.id, user }))];
  const q = query.trim().toLowerCase();
  const matches = q
    ? choices.filter((c) => (c.id === CURRENT_USER ? 'current user' : (c.user?.name ?? '')).toLowerCase().includes(q))
    : choices;
  const chosenUser = people.find((p) => p.id === value);

  useLayoutEffect(() => {
    if (!open) return;
    const r = buttonRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: r.left, width: r.width });
  }, [open]);

  // A press or a scroll outside the list closes it (only the list: the field popup stays), like OptionSelect
  useEffect(() => {
    if (!open) return;
    const shut = (e: Event) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || (e.type === 'pointerdown' && buttonRef.current?.contains(target))) return;
      setOpen(false);
      setPos(null);
    };
    document.addEventListener('pointerdown', shut);
    window.addEventListener('scroll', shut, true);
    return () => {
      document.removeEventListener('pointerdown', shut);
      window.removeEventListener('scroll', shut, true);
    };
  }, [open]);

  function openList() {
    setQuery('');
    setActive(Math.max(0, choices.findIndex((c) => c.id === value)));
    setOpen(true);
  }
  function close() {
    setOpen(false);
    setPos(null);
    buttonRef.current?.focus();
  }
  function choose(choice: Choice) {
    onChange(choice.id);
    close();
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault(); // handled: the field popup stays open (usePopup skips a handled Esc)
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = matches.length;
      if (n) setActive(e.key === 'ArrowDown' ? (active + 1) % n : (active - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches[active]) choose(matches[active]);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={open ? 'user-options__button is-open' : 'user-options__button'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => (open ? (setOpen(false), setPos(null)) : openList())}
      >
        <span className="user-options__value">
          {value === CURRENT_USER ? (
            <CurrentUserToken />
          ) : chosenUser ? (
            <UserPill user={chosenUser} />
          ) : (
            'Select an option'
          )}
        </span>
        <AppIcon name="ChevronDown" size={16} />
      </button>
      {open && pos && (
        <div ref={panelRef} className="user-options__panel" role="dialog" style={pos}>
          <input
            className="user-options__search"
            role="combobox"
            aria-expanded
            aria-label="Find an option"
            placeholder="Find an option"
            value={query}
            autoFocus
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <hr className="user-options__line" />
          <ul className="user-options__list" role="listbox" aria-label="Options">
            {matches.map((choice, i) => (
              <li
                key={choice.id ?? 'none'}
                role="option"
                aria-selected={choice.id === value}
                className={i === active ? 'user-options__option is-active' : 'user-options__option'}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(choice)}
              >
                {choice.id === CURRENT_USER ? <CurrentUserToken /> : choice.user ? <UserPill user={choice.user} /> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
