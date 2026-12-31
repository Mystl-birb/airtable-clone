'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { TrashedBase } from '@airtable/contract';
import type { CurrentUser } from '@/lib/session';
import { timeAgo } from '@/lib/format/timeAgo';
import { useRestoreBase } from '@/lib/bases/useRestoreBase';
import { useTrash } from '@/lib/bases/useTrash';
import { AppIcon } from '@/components/ui/AppIcon';

// The four help links go to airtable.com support pages: decorative here (pages we don't build)
const HELP_LINKS = ['backups', 'base trash', 'workspace trash', 'record revision history'];

// "Trash" from the account menu: every base the user deleted in the past 7 days, newest first, each with Restore.
// Measured on airtable.com: the first link (backups) has focus when it opens; Esc closes it. Like our Create dialog,
// the × and a click on the dim backdrop close it too. Restore (seen in the user's screenshots): a spinner while it
// runs, then a green "Restored"; the row stays until the dialog closes, and the base is back on Home.
// Nothing deleted: "Nothing has been deleted in the past seven days."
export function TrashDialog({ user, onClose }: { user: CurrentUser; onClose: () => void }) {
  const titleId = useId();
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const trash = useTrash();
  const initial = (user.name || user.email).charAt(0).toUpperCase(); // same letter as the top-bar avatar
  const now = Date.now();

  useEffect(() => {
    firstLinkRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <>
      <div className="create-dialog__backdrop" onClick={onClose} />
      <div className="create-dialog__layer">
        <div className="trash-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div className="trash-dialog__head">
            <h2 className="trash-dialog__title" id={titleId}>
              Trash
            </h2>
            <p className="trash-dialog__intro">
              This is your workspace trash for deleted bases and workspaces. Learn more about{' '}
              {HELP_LINKS.map((label, i) => (
                <span key={label}>
                  {i === HELP_LINKS.length - 1 && 'and '}
                  <a ref={i === 0 ? firstLinkRef : undefined} href="#">
                    {label}
                  </a>
                  {i < HELP_LINKS.length - 1 && ', '}
                </span>
              ))}
            </p>
            <button type="button" className="trash-dialog__close" aria-label="Close dialog" onClick={onClose}>
              <AppIcon name="X" size={16} />
            </button>
          </div>

          <div className="trash-dialog__body">
            <div className="trash-dialog__scroll">
              {trash.isError && <p>{trash.error.message}</p>}
              {trash.isSuccess && trash.data.length === 0 && (
                <p className="trash-empty">Nothing has been deleted in the past seven days.</p>
              )}
              {trash.isSuccess && trash.data.length > 0 && (
                <ul className="trash-list">
                  {trash.data.map((base) => (
                    <TrashItem key={base.id} base={base} initial={initial} now={now} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.querySelector('.app') ?? document.body,
  );
}

// "17 seconds ago" (airtable.com's Trash counts seconds; Home says "just now"). From a minute on, the Home wording.
// Only the seconds case was seen on airtable.com.
function deletedAgo(iso: string, now: number): string {
  const seconds = Math.max(1, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return `${seconds} second${seconds === 1 ? '' : 's'} ago`;
  return timeAgo(iso, now);
}

// The tooltip on the time: "Dec 24, 2026, 1:46:47 PM" (airtable.com's title attribute)
function fullDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

// One row. It has its own useRestoreBase, so every row remembers its own state: Restore → spinner (isPending)
// → "Restored" (isSuccess). A failed restore shows the Restore button again (isError = back to the start).
function TrashItem({ base, initial, now }: { base: TrashedBase; initial: string; now: number }) {
  const restore = useRestoreBase();
  const line = `You deleted a base: ${base.name}`;
  return (
    <li className="trash-item">
      <span className="trash-item__avatar" aria-hidden="true">
        {initial}
      </span>
      <div className="trash-item__text">
        <div className="trash-item__line">
          <p className="trash-item__title" title={line}>
            {line}
          </p>
          {/* role=status: screen readers hear "Restoring…" / "Restored" when the box changes */}
          <div className={restore.isPending ? 'trash-item__restore-box is-busy' : 'trash-item__restore-box'} role="status">
            {restore.isPending ? (
              <span className="trash-item__spinner">
                <AppIcon name="CircleDashed" size={16} />
                <span className="visually-hidden">Restoring…</span>
              </span>
            ) : restore.isSuccess ? (
              <span className="trash-item__restored">Restored</span>
            ) : (
              <button
                type="button"
                className="trash-item__restore"
                aria-label={`Restore base ${base.name}`}
                onClick={() => restore.mutate(base.id)}
              >
                Restore
              </button>
            )}
          </div>
        </div>
        <p className="trash-item__when" title={fullDate(base.deletedAt)}>
          {deletedAgo(base.deletedAt, now)}
        </p>
      </div>
    </li>
  );
}