'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

type Access = 'collaborative' | 'personal' | 'locked';
const ACCESS: { id: Access; icon: IconName; label: string }[] = [
  { id: 'collaborative', icon: 'UsersThree', label: 'Collaborative' },
  { id: 'personal', icon: 'User', label: 'Personal' },
  { id: 'locked', icon: 'Lock', label: 'Locked' },
];

// Create new... → Grid opens this (lesson 30b; airtable.com: role=dialog, 400 wide, where the menu was).
// The name box is focused with the suggested name selected; Enter or "Create new view" creates it, Cancel / Esc /
// a click outside closes it (Esc puts focus back on "Create new...", usePopup).
// Who can edit: only Collaborative exists here (no sharing yet). The other two can be picked but change nothing,
// and their explanation line was not captured, so it is only shown for Collaborative.
export function ViewCreateDialog({
  at,
  anchorRef,
  suggestedName,
  busy,
  onCreate,
  onClose,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  suggestedName: string;
  busy: boolean;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(suggestedName);
  const [access, setAccess] = useState<Access>('collaborative');
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  usePopup({ popupRef: boxRef, anchorRef, onClose });

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const trimmed = name.trim();

  return createPortal(
    <div
      ref={boxRef}
      className="view-create-dialog"
      role="dialog"
      aria-label="Create new view"
      style={{ top: at.top, left: at.left }}
    >
      {/* A form: Enter in the name box submits it */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed && !busy) onCreate(trimmed);
        }}
      >
        <div className="view-create-dialog__name">
          <input
            ref={inputRef}
            className="view-create-dialog__input"
            aria-label="Update view name"
            value={name}
            maxLength={255}
            onChange={(e) => setName(e.target.value)}
          />
          {/* airtable.com keeps an empty, hidden 18px line here for errors (not captured) */}
          <div className="view-create-dialog__error" aria-hidden="true" />
        </div>
        <div className="view-create-dialog__heading">Who can edit</div>
        <div className="view-create-dialog__access">
          <div className="view-create-dialog__radios" role="radiogroup" aria-label="Who can edit">
            {ACCESS.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={access === a.id}
                className="view-radio"
                onClick={() => setAccess(a.id)}
              >
                <span className="view-radio__circle">
                  <span className="view-radio__dot" />
                </span>
                <AppIcon name={a.icon} size={16} />
                <span className="view-radio__label">{a.label}</span>
              </button>
            ))}
          </div>
          {access === 'collaborative' && (
            <div className="view-create-dialog__note">All collaborators can edit the configuration</div>
          )}
        </div>
        <div className="view-create-dialog__foot">
          <button type="button" className="view-create-dialog__cancel" onClick={onClose}>
            Cancel
          </button>
          {/* The blue button from the Duplicate table dialog (lesson 29b) */}
          <button type="submit" className="dup-dialog__ok" disabled={!trimmed || busy}>
            Create new view
          </button>
        </div>
      </form>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}