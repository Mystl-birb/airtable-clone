'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Collaborator, FieldSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { UserAvatar, UserPill, cellUserIds } from '@/components/fields/Users';

type UserField = Extract<FieldSummary, { type: 'singleCollaborator' }>;

// Lesson 44b: a User cell being edited (measured, scratchpad base24/ w130):
// - a 250-wide list hangs from the cell (1px right of its left edge, at its bottom), white, radius 3, a 2px grey ring;
// - "Find a user by name or email" search (32 tall, padding 8), a line (margin 0 8 8);
// - rows 52 tall (padding 8): first an empty "None" row, then each user: 36px avatar, name 13px/18 and the e-mail
//   11px/18 at .75 under it; the last row "Invite a new user" (38 tall) opens InviteUserDialog;
// - the row under the mouse / the arrow keys is grey .05.
// Picking a user saves and closes. With "Allow adding multiple users" on, a pick adds that user to the cell (a pick
// of one already in it takes them out: ours). Works like SelectCellEditor: the list is a portal into .app (the
// selected cell has a transform), Esc closes without a change, a blur elsewhere closes (not Alt+Tab).
export function UserCellEditor({
  field,
  value,
  people,
  startText,
  onSave,
  onInvite,
  onClose,
}: {
  field: UserField;
  value: unknown;
  people: Collaborator[];
  startText: string;
  onSave: (value: string | string[] | null) => void;
  onInvite: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [query, setQuery] = useState(startText);
  const [active, setActive] = useState(0);
  const ids = cellUserIds(value);
  const inCell = people.filter((p) => ids.includes(p.id));

  useLayoutEffect(() => {
    const cell = ref.current?.closest('[role="gridcell"]')?.getBoundingClientRect();
    if (cell) setPos({ top: cell.bottom, left: cell.left + 1 });
  }, []);

  function finish(keepFocus: boolean, then?: () => void) {
    if (done.current) return;
    done.current = true;
    then?.();
    if (keepFocus) ref.current?.closest<HTMLElement>('[role="gridcell"]')?.focus({ preventScroll: true });
    onClose();
  }

  const q = query.trim().toLowerCase();
  const matches = q
    ? people.filter((p) => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q))
    : people;
  // The rows in order: None (not while searching: ours), the users, Invite. One list, so ↑ / ↓ walk all of them.
  type Row = { kind: 'none' } | { kind: 'user'; user: Collaborator } | { kind: 'invite' };
  const rows: Row[] = [
    ...(q ? [] : [{ kind: 'none' } as const]),
    ...matches.map((user) => ({ kind: 'user' as const, user })),
    { kind: 'invite' },
  ];
  const current = Math.min(active, rows.length - 1);

  function choose(row: Row) {
    if (row.kind === 'invite') {
      finish(false, onInvite);
      return;
    }
    if (row.kind === 'none') {
      finish(true, () => ids.length && onSave(null));
      return;
    }
    const id = row.user.id;
    if (!field.options.allowMultiple) {
      finish(true, () => id !== ids[0] && onSave(id));
      return;
    }
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    finish(true, () => onSave(next.length ? next : null));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = rows.length;
      setActive(e.key === 'ArrowDown' ? (current + 1) % n : (current - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(rows[current]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(true);
    }
  }

  return (
    <div
      ref={ref}
      className="select-editor user-editor"
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null;
        if (!ref.current?.contains(to) && !popRef.current?.contains(to) && document.hasFocus()) finish(false);
      }}
    >
      <div className="select-editor__value user-editor__value" role="combobox" aria-expanded aria-label="User">
        {inCell.map((user) => (
          <UserPill key={user.id} user={user} />
        ))}
      </div>
      {pos &&
        createPortal(
          <div ref={popRef} className="user-popover" style={pos}>
            <input
              className="user-popover__search"
              role="combobox"
              aria-expanded
              aria-label="Find a user by name or email"
              placeholder="Find a user by name or email"
              value={query}
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
            <hr className="user-popover__line" />
            <ul className="user-popover__list" role="listbox">
              {rows.map((row, i) => (
                <li
                  key={row.kind === 'user' ? row.user.id : row.kind}
                  role="option"
                  aria-selected={i === current}
                  className={[
                    'user-popover__row',
                    row.kind === 'invite' && 'user-popover__row--invite',
                    i === current && 'is-active',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onMouseEnter={() => setActive(i)}
                  // mousedown + preventDefault: the search box keeps the focus (a blur would close the list first)
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(row)}
                >
                  {row.kind === 'none' && <span aria-label="None" />}
                  {row.kind === 'user' && (
                    <>
                      <UserAvatar user={row.user} size={36} />
                      <span className="user-popover__who">
                        <span className="user-popover__name">{row.user.name}</span>
                        <span className="user-popover__email">{row.user.email}</span>
                      </span>
                      {field.options.allowMultiple && ids.includes(row.user.id) && (
                        <AppIcon name="Check" size={16} className="user-popover__check" />
                      )}
                    </>
                  )}
                  {row.kind === 'invite' && 'Invite a new user'}
                </li>
              ))}
            </ul>
          </div>,
          document.querySelector('.app') ?? document.body,
        )}
    </div>
  );
}
