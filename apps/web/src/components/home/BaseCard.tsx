import { useState } from 'react';
import Link from 'next/link';
import type { BaseSummary } from '@airtable/contract';
import { timeAgo } from '@/lib/format/timeAgo';
import { AppIcon } from '@/components/ui/AppIcon';
import { BaseIcon } from './BaseIcon';
import { BaseMoreButton } from './BaseMoreButton';
import { BaseNameInput } from './BaseNameInput';
import { BaseStarButton } from './BaseStarButton';

// One base in the grid view. Hover look (bigger shadow, ☆ and ⋯ appear, "Open data") is all CSS.
// The name link covers the whole card (CSS ::after); it goes nowhere until the base page (lesson 28).
// While renaming, the link + buttons are swapped for the input (Airtable hides ☆ and ⋯ too).
// onDelete comes from HomeBases: the delete hook must live in a component that stays on screen (see useDeleteBase).
// No 'use client' needed: HomeBases (a client component) imports this, so it already runs in the browser.
export function BaseCard({
  base,
  now,
  onDelete,
}: {
  base: BaseSummary;
  now: number;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="base-card" role="region" aria-label={base.name}>
      <div className="base-card__inner">
        <div className="base-card__icon-box">
          <BaseIcon name={base.name} color={base.color} />
        </div>
        <div className="base-card__body">
          <div className="base-card__name-row">
            {editing ? (
              <BaseNameInput base={base} onDone={() => setEditing(false)} />
            ) : (
              <>
                <Link className="base-card__link" href={`/base/${base.id}`}>
                  <h3 className="base-name">{base.name}</h3>
                </Link>
                <div className="base-card__actions">
                  <BaseStarButton base={base} className="base-card__btn" />
                  <BaseMoreButton
                    base={base}
                    className="base-card__btn"
                    onRename={() => setEditing(true)}
                    onDelete={onDelete}
                  />
                </div>
              </>
            )}
          </div>
          <div className="base-card__meta">
            <span className="base-card__opened">Opened {timeAgo(base.lastOpenedAt, now)}</span>
            <span className="base-card__open">
              <AppIcon name="Database" size={16} />
              Open data
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}