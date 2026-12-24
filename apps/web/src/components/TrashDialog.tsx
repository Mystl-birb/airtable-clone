'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { TrashedBase } from '@airtable/contract';
import type { CurrentUser } from '@/lib/session';
import { timeAgo } from '@/lib/timeAgo';
import { useRestoreBase } from '@/lib/useRestoreBase';
import { useTrash } from '@/lib/useTrash';
import { AppIcon } from './AppIcon';

// The four help links go to airtable.com support pages: decorative here (pages we don't build)
const HELP_LINKS = ['backups', 'base trash', 'workspace trash', 'record revision history'];

// "Trash" from the account menu: every base the user deleted, newest first, each with Restore.
// Measured on airtable.com: the first link (backups) has focus when it opens; Esc closes it. Like our Create dialog,
// the × and a click on the dim backdrop close it too. Restore takes the base out of the trash: the row leaves this
// list and the base is back on Home (both lists refetch, see useTrash). Airtable's own result of Restore and its
// empty trash were not captured.
export function TrashDialog({ user, onClose }: { user: CurrentUser; onClose: () => void }) {
  const titleId = useId();
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const trash = useTrash();
  const restore = useRestoreBase();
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
              {trash.isSuccess && (
                <ul className="trash-list">
                  {trash.data.map((base) => (
                    <TrashItem
                      key={base.id}
                      base={base}
                      initial={initial}
                      now={now}
                      restoring={restore.isPending && restore.variables === base.id}
                      onRestore={() => restore.mutate(base.id)}
                    />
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

function TrashItem({
  base,
  initial,
  now,
  restoring,
  onRestore,
}: {
  base: TrashedBase;
  initial: string;
  now: number;
  restoring: boolean;
  onRestore: () => void;
}) {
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
          <div className="trash-item__restore-box">
            <button
              type="button"
              className="trash-item__restore"
              aria-label={`Restore base ${base.name}`}
              disabled={restoring}
              onClick={onRestore}
            >
              Restore
            </button>
          </div>
        </div>
        <p className="trash-item__when" title={fullDate(base.deletedAt)}>
          {deletedAgo(base.deletedAt, now)}
        </p>
      </div>
    </li>
  );
}