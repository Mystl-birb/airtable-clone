'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Collaborator } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { UserAvatar } from '@/components/fields/Users';

// A long text box with airtable.com's "@" mentions (expanded record). Measured (scratchpad base34/ w108-record0):
// every long text editor has an "@" in its bottom-right corner (28.4x34, padding 8, 13px/18 500, opacity .5, 4px from
// the right; the box keeps 32px free under the text for it). Seen in the user's screenshot: typing "@" (or clicking the
// "@", which types one) opens a list at the text cursor: the base's users (24px avatar + name), a line, then
// "Invite a collaborator...". The first row is highlighted with a blue ring.
// Ours: picking a user writes "@Name " as plain text (airtable.com keeps a real mention token: our cells are plain
// strings), ↑ / ↓ / Enter / Tab / Esc work the list, the text after the "@" filters it, a space or moving the cursor
// before the "@" closes it. Saved on blur like the other boxes.
type Mention = { at: number; caret: number }; // where the "@" is, and where the text cursor is now

export function MentionTextArea({
  className,
  label,
  value,
  autoFocus = false,
  people,
  onSave,
  onInvite,
}: {
  className: string;
  label: string;
  value: unknown;
  autoFocus?: boolean;
  people: Collaborator[];
  onSave: (value: string | null) => void;
  onInvite: () => void;
}) {
  const text = typeof value === 'string' ? value : '';
  const [draft, setDraft] = useState(text);
  const [was, setWas] = useState(text);
  if (text !== was) {
    // the cell changed elsewhere (an undo, another save): the box follows it
    setWas(text);
    setDraft(text);
  }
  const [mention, setMention] = useState<Mention | null>(null);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const caretAfter = useRef<number | null>(null); // where to put the cursor after React writes the new text

  const query = mention ? draft.slice(mention.at + 1, mention.caret).toLowerCase() : '';
  const shown = mention ? people.filter((p) => p.name.toLowerCase().includes(query)) : [];
  const rows = shown.length + 1; // the users, then "Invite a collaborator..."
  const current = Math.min(active, rows - 1);

  // After a pick / the "@" button: put the cursor where it belongs (React has just written the new value)
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (el && caretAfter.current !== null) {
      el.setSelectionRange(caretAfter.current, caretAfter.current);
      caretAfter.current = null;
    }
  });
  // The list hangs under the "@" (placed from the user's screenshot: 10px right of it, 26px under its line's top)
  useLayoutEffect(() => {
    const el = areaRef.current;
    setPos(mention && el ? caretPoint(el, mention.at) : null);
  }, [mention, draft]);

  // Is the cursor still inside an "@word"? (no space between the "@" and the cursor)
  function follow(el: HTMLTextAreaElement, open: Mention | null) {
    const caret = el.selectionStart;
    if (!open || caret <= open.at || el.value[open.at] !== '@' || /\s/.test(el.value.slice(open.at + 1, caret))) {
      setMention(null);
    } else {
      setMention({ at: open.at, caret });
    }
  }
  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget;
    setDraft(el.value);
    const typed = (e.nativeEvent as InputEvent).data;
    if (typed === '@') {
      setMention({ at: el.selectionStart - 1, caret: el.selectionStart });
      setActive(0);
    } else {
      follow(el, mention);
    }
  }
  function pick(i: number) {
    if (!mention) return;
    const user = shown[i];
    setMention(null);
    if (!user) {
      onInvite(); // "Invite a collaborator..." = the grid's invite window
      return;
    }
    const insert = `@${user.name} `;
    setDraft(draft.slice(0, mention.at) + insert + draft.slice(mention.caret));
    caretAfter.current = mention.at + insert.length;
  }
  // The corner "@": types an "@" where the cursor is (the end if the box wasn't focused) and opens the list
  function typeAt() {
    const el = areaRef.current;
    if (!el) return;
    const focused = document.activeElement === el;
    const at = focused ? el.selectionStart : draft.length;
    const end = focused ? el.selectionEnd : draft.length;
    el.focus();
    setDraft(draft.slice(0, at) + '@' + draft.slice(end));
    caretAfter.current = at + 1;
    setMention({ at, caret: at + 1 });
    setActive(0);
  }

  return (
    <>
      <textarea
        ref={areaRef}
        className={className}
        aria-label={label}
        value={draft}
        autoFocus={autoFocus}
        onChange={onChange}
        onSelect={(e) => mention && follow(e.currentTarget, mention)}
        onBlur={() => {
          setMention(null);
          if (draft !== text) onSave(draft === '' ? null : draft);
        }}
        onKeyDown={(e) => {
          if (!mention) return; // Enter = a new line, as in any long text
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActive(e.key === 'ArrowDown' ? (current + 1) % rows : (current - 1 + rows) % rows);
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            pick(current);
          } else if (e.key === 'Escape') {
            e.preventDefault(); // only the list closes, not the record window
            setMention(null);
          }
        }}
      />
      <button
        type="button"
        className={mention ? 'mention-at is-open' : 'mention-at'}
        aria-label="Mention a collaborator"
        tabIndex={-1}
        // mousedown + preventDefault: the text box keeps the focus and its cursor
        onMouseDown={(e) => e.preventDefault()}
        onClick={typeAt}
      >
        @
      </button>
      {mention &&
        pos &&
        createPortal(
          <ul className="mention-pop" role="listbox" aria-label="Mention a collaborator" style={pos}>
            {shown.map((user, i) => (
              <li
                key={user.id}
                role="option"
                aria-selected={i === current}
                className={i === current ? 'mention-pop__row is-active' : 'mention-pop__row'}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
              >
                <UserAvatar user={user} size={24} />
                <span className="mention-pop__name">{user.name}</span>
              </li>
            ))}
            <li
              role="option"
              aria-selected={current === shown.length}
              className={[
                'mention-pop__row mention-pop__row--invite',
                shown.length && 'has-line',
                current === shown.length && 'is-active',
              ]
                .filter(Boolean)
                .join(' ')}
              onMouseEnter={() => setActive(shown.length)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(shown.length)}
            >
              <span className="mention-pop__invite-icon">
                <AppIcon name="User" size={14} />
              </span>
              <span className="mention-pop__name">Invite a collaborator...</span>
            </li>
          </ul>,
          document.querySelector('.app') ?? document.body,
        )}
    </>
  );
}

// Where a character of a textarea is on screen: a hidden copy of the box with the same font, width and padding,
// filled with the text up to that character, then a marker <span>. Textareas can't tell where their characters are.
function caretPoint(el: HTMLTextAreaElement, index: number) {
  const style = getComputedStyle(el);
  const copy = document.createElement('div');
  for (const key of [
    'boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth',
    'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight',
    'lineHeight', 'letterSpacing',
  ] as const) {
    copy.style[key] = style[key];
  }
  Object.assign(copy.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '0',
    left: '-9999px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  });
  copy.textContent = el.value.slice(0, index);
  const marker = document.createElement('span');
  marker.textContent = '@';
  copy.append(marker);
  document.body.append(copy);
  const box = el.getBoundingClientRect();
  const left = box.left + marker.offsetLeft - el.scrollLeft + 10;
  const top = box.top + marker.offsetTop - el.scrollTop + 26 * (parseFloat(style.lineHeight) / 32 || 1);
  copy.remove();
  return { left: Math.min(left, window.innerWidth - 210), top };
}
