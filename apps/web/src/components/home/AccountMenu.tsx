'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';
import type { CurrentUser } from '@/lib/session';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { TrashDialog } from './TrashDialog';

type Entry = {
  icon: IconName;
  label: string;
  href?: string; // a link (Airtable uses <a> for these); without href it's a button
  chevron?: boolean; // opens a sub-panel on airtable.com (decorative here)
  pill?: 'business' | 'beta';
  action?: 'logout' | 'trash';
};

// The menu's five groups, in airtable.com's order. A divider is drawn between groups.
// Working: Account (page in lesson 19b), Trash (lesson 24b) and Log out. The rest: looks only.
const GROUPS: Entry[][] = [
  [{ icon: 'Plus', label: 'Add another account' }],
  [
    { icon: 'User', label: 'Account', href: '/account' },
    { icon: 'Users', label: 'Manage groups', pill: 'business' },
    { icon: 'Bell', label: 'Notification preferences', chevron: true },
    { icon: 'Translate', label: 'Language preferences', chevron: true },
    { icon: 'Palette', label: 'Appearance', chevron: true, pill: 'beta' },
  ],
  [
    { icon: 'EnvelopeSimple', label: 'Contact sales', href: '#' },
    { icon: 'UpsellStar', label: 'Upgrade', href: '#' },
    { icon: 'EnvelopeSimple', label: 'Tell a friend', href: '#' },
  ],
  [
    { icon: 'Link', label: 'Integrations' },
    { icon: 'Wrench', label: 'Builder hub', href: '#' },
  ],
  [
    { icon: 'Trash', label: 'Trash', action: 'trash' },
    { icon: 'SignOut', label: 'Log out', action: 'logout' },
  ],
];

// The avatar button + its dropdown. Behaviour copied from airtable.com: click toggles, the first item gets focus,
// Esc closes and puts focus back on the avatar, a click anywhere outside closes, Tab walks the items.
export function AccountMenu({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const initial = (user.name || user.email).charAt(0).toUpperCase();

  const logout = useMutation({
    mutationFn: async () => {
      const res = await browserApi.auth.logout({ body: {} });
      if (res.status !== 200) throw new Error('Logout failed');
    },
    // A full page load (not router.push): every bit of the old user's state in this tab, like the TanStack
    // cache, is thrown away. The cookie is gone now, so proxy.ts shows the marketing page at "/".
    onSuccess: () => window.location.assign('/'),
  });

  // While open: focus the first item, listen for outside clicks and Esc. The cleanup removes the listeners
  // when the menu closes (or the component unmounts), so they never pile up.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('.acct-menu__item')?.focus();

    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      // clicks on the avatar itself are left to its onClick (which toggles), or it would close and reopen
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function runAction(action: Entry['action']) {
    if (action === 'logout') logout.mutate();
    if (action === 'trash') {
      setOpen(false); // the menu closes, the Trash dialog opens (airtable.com)
      setTrashOpen(true);
    }
  }

  // Closing Trash puts the focus back on the avatar, where the user started (our choice: not measured)
  function closeTrash() {
    setTrashOpen(false);
    buttonRef.current?.focus();
  }

  function renderEntry(entry: Entry) {
    const inside = (
      <>
        <AppIcon name={entry.icon} size={16} />
        <span className="acct-menu__label">
          {entry.label}
          {entry.pill === 'business' && (
            <span className="acct-menu__pill acct-menu__pill--business">
              <AppIcon name="AirtablePlusFill" size={12} />
              Business
            </span>
          )}
          {entry.pill === 'beta' && <span className="acct-menu__pill acct-menu__pill--beta">Beta</span>}
        </span>
        {entry.chevron && <AppIcon name="ChevronDown" size={16} className="acct-menu__chevron" />}
      </>
    );

    if (entry.href === '/account') {
      // a real page: close the menu too (the top bar stays mounted when Next navigates)
      return (
        <Link className="acct-menu__item" href={entry.href} onClick={() => setOpen(false)}>
          {inside}
        </Link>
      );
    }
    if (entry.href) {
      return <a className="acct-menu__item" href={entry.href}>{inside}</a>; // decorative link
    }
    return (
      <button
        type="button"
        className="acct-menu__item"
        disabled={entry.action === 'logout' && logout.isPending}
        onClick={entry.action ? () => runAction(entry.action) : undefined}
      >
        {inside}
      </button>
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="app-avatar"
        aria-label="Account"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="app-avatar__icon">{initial}</span>
      </button>

      {open && (
        <div ref={menuRef} className="acct-menu" role="dialog" aria-label="Account">
          <ul className="acct-menu__list">
            <li className="acct-menu__head">
              <p className="acct-menu__name">{user.name}</p>
              <p className="acct-menu__email">{user.email}</p>
            </li>
            {GROUPS.map((group, i) => (
              <Fragment key={i}>
                {i > 0 && <li className="acct-menu__divider" role="presentation" />}
                {group.map((entry) => (
                  <li key={entry.label}>{renderEntry(entry)}</li>
                ))}
              </Fragment>
            ))}
          </ul>
        </div>
      )}

      {trashOpen && <TrashDialog user={user} onClose={closeTrash} />}
    </>
  );
}