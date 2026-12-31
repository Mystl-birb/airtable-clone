'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBase } from '@/lib/bases/useBase';
import { useTable } from '@/lib/tables/useTable';
import { looksLikeEmail } from '@/lib/format/email';
import { usePopup } from '@/lib/hooks/usePopup';

// Lesson 44b: a User cell's "Invite a new user" (measured, scratchpad base24/ w137 + w144):
// - a dim page rgba(0,0,0,.25) and a white box 512 wide in the middle (padding 32, radius 6, a 2px .1 ring,
//   bounceIn .24s), × top-right (24 round, X at .75);
// - "Invite a new user" 22.4px/33.6 500; "Email" (13px .75) over a 298.7 input (padding 8, radius 3, ring
//   2px .1, .25 when focused);
// - "Invite as": two radios, "Base collaborator / Allow access to only <base> ⓘ" (picked) and "Workspace
//   collaborator / Allow access to any base in <workspace> ⓘ" (titles 14.4px/21.6 500);
// - "Permissions": a 224 button "Creator ⌄" opening a menu of Creator / Editor / Commenter / Read only, each with
//   its line of grey 11px text, ✓ on the chosen one; the menu's right edge on the button's, 8px under it;
// - Cancel + blue "Send invite and add to record" (half see-through until the e-mail looks like a@b.c).
// The user asked for this window to work but NOT to send anything: Send is a button that does nothing (no
// e-mails, no new users; lesson 52 builds sharing). The ⓘ help links are decorative (pages we don't build).
const PERMISSIONS = [
  { id: 'create', label: 'Creator', note: 'Can fully configure this base, including automations and interfaces' },
  {
    id: 'edit',
    label: 'Editor',
    note: "Can add, edit, and delete records and views but can't configure base or interfaces",
  },
  {
    id: 'comment',
    label: 'Commenter',
    note: 'Can view and leave comments in the base and interfaces. Can create personal views',
  },
  { id: 'read', label: 'Read only', note: 'Can only view records' },
] as const;
type Permission = (typeof PERMISSIONS)[number]['id'];

export function InviteUserDialog({ tableId, onClose }: { tableId: string; onClose: () => void }) {
  const table = useTable(tableId);
  const base = useBase(table.data?.baseId ?? '');
  const [email, setEmail] = useState('');
  const [inviteAs, setInviteAs] = useState<'base' | 'workspace'>('base');
  const [permission, setPermission] = useState<Permission>('create');
  const [menuOpen, setMenuOpen] = useState(false);
  const permissionRef = useRef<HTMLButtonElement>(null);
  const valid = looksLikeEmail(email.trim());
  const chosen = PERMISSIONS.find((p) => p.id === permission)!;

  // Esc closes the window (ours: not captured), unless it is closing the Permissions menu first
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !menuOpen) onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, onClose]);

  return createPortal(
    <div className="invite">
      <div className="invite__backdrop" onClick={onClose} />
      <div className="invite__layer">
        <div className="invite__box" role="dialog" aria-modal="true" aria-labelledby="invite-title">
          <h3 id="invite-title" className="invite__title">
            Invite a new user
          </h3>
          <label className="invite__block">
            <span className="invite__label">Email</span>
            <input
              className="invite__email"
              type="email"
              value={email}
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="invite__block">
            <div className="invite__label">Invite as</div>
            <InviteRadio
              checked={inviteAs === 'base'}
              onPick={() => setInviteAs('base')}
              title="Base collaborator"
              quiet="Allow access to only"
              name={base.data?.name ?? ''}
              help="Learn more about base collaborators"
            />
            <InviteRadio
              checked={inviteAs === 'workspace'}
              onPick={() => setInviteAs('workspace')}
              title="Workspace collaborator"
              quiet="Allow access to any base in"
              name={base.data?.workspace.name ?? ''}
              help="Learn more about workspace collaborators"
            />
          </div>
          <div className="invite__block invite__block--last">
            <div className="invite__label">Permissions</div>
            <button
              ref={permissionRef}
              type="button"
              className="invite__permission"
              aria-label={`Select permission level. Current permission level: ${chosen.label}`}
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="invite__permission-label">{chosen.label}</span>
              <AppIcon name="ChevronDown" size={16} />
            </button>
          </div>
          <div className="invite__footer">
            <button type="button" className="invite__cancel" onClick={onClose}>
              Cancel
            </button>
            {/* does nothing on purpose (the user's request): no invite is sent */}
            <button type="button" className="invite__send" aria-disabled={!valid}>
              Send invite and add to record
            </button>
          </div>
          <button type="button" className="invite__close" aria-label="Close dialog" onClick={onClose}>
            <AppIcon name="X" size={16} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <PermissionMenu
          anchorRef={permissionRef}
          value={permission}
          onPick={(id) => {
            setPermission(id);
            setMenuOpen(false);
            permissionRef.current?.focus();
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

function InviteRadio({
  checked,
  onPick,
  title,
  quiet,
  name,
  help,
}: {
  checked: boolean;
  onPick: () => void;
  title: string;
  quiet: string;
  name: string;
  help: string;
}) {
  return (
    <label className="invite__radio">
      <input type="radio" name="invite-as" checked={checked} onChange={onPick} />
      <span className="invite__radio-text">
        <span className="invite__radio-title">{title}</span>
        <span className="invite__radio-sub">
          <span className="invite__quiet">{quiet}</span> {name}
          {/* a support page on airtable.com: decorative */}
          <span className="invite__help" title={help}>
            <AppIcon name="Question" size={16} />
          </span>
        </span>
      </span>
    </label>
  );
}

// The Permissions list: a menu (↑ / ↓ move, Enter / click pick, Esc closes it and keeps the window open)
function PermissionMenu({
  anchorRef,
  value,
  onPick,
  onClose,
}: {
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  value: Permission;
  onPick: (id: Permission) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number; maxHeight: number } | null>(null);
  usePopup({ popupRef: ref, anchorRef, onClose, itemSelector: '[role="menuitemradio"]' });

  // right edge on the button's, 8px under it (measured); as tall as the window allows, then it scrolls
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = r.bottom + 8;
    setPos({ top, right: window.innerWidth - r.right, maxHeight: window.innerHeight - top - 24 });
  }, [anchorRef]);

  useEffect(() => {
    if (pos) ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [pos]);

  if (!pos) return null;
  return (
    <div ref={ref} className="invite-menu" role="dialog" style={pos}>
      <ul className="invite-menu__list" role="menu">
        {PERMISSIONS.map((p) => (
          <li
            key={p.id}
            role="menuitemradio"
            aria-checked={p.id === value}
            tabIndex={-1}
            className="invite-menu__item"
            onClick={() => onPick(p.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(p.id);
              }
            }}
          >
            <span className="invite-menu__row">
              <span className="invite-menu__label">{p.label}</span>
              {p.id === value && <AppIcon name="Check" size={16} className="invite-menu__check" />}
            </span>
            <span className="invite-menu__note">{p.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
