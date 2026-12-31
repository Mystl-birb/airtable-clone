import { useState } from 'react';
import Link from 'next/link';
import type { BaseSummary } from '@airtable/contract';
import { timeAgo } from '@/lib/format/timeAgo';
import { BaseIcon } from './BaseIcon';
import { BaseMoreButton } from './BaseMoreButton';
import { BaseNameInput } from './BaseNameInput';
import { BaseStarButton } from './BaseStarButton';

// The list view: a header (Name | Last opened | Workspace) and one row per base. ARIA table roles like airtable.com.
export function BaseList({
  bases,
  now,
  onDelete,
}: {
  bases: BaseSummary[];
  now: number;
  onDelete: (id: string) => void;
}) {
  return (
    <div role="table" aria-label="Bases">
      <div className="base-list__head" role="rowgroup">
        <div className="base-list__cols" role="row">
          <p className="base-list__colhead" role="columnheader">Name</p>
          <div className="base-list__cells">
            <p className="base-list__colhead" role="columnheader">Last opened</p>
            <p className="base-list__colhead" role="columnheader">Workspace</p>
          </div>
        </div>
        <hr className="base-list__rule" />
      </div>

      <div className="base-list__rows" role="rowgroup">
        {bases.map((base) => (
          <BaseRow key={base.id} base={base} now={now} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
}

// One row. Its own component so every row has its own `editing` state (hooks can't go inside .map()).
function BaseRow({ base, now, onDelete }: { base: BaseSummary; now: number; onDelete: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const starred = base.starredAt !== null;

  return (
    <div className="base-list__item">
      <div className="base-row">
        <div className="base-list__cols" role="row" aria-label={base.name}>
          <div className="base-row__name" role="rowheader">
            <BaseIcon name={base.name} color={base.color} small />
            <div className={editing ? 'base-row__title is-editing' : 'base-row__title'}>
              {editing ? (
                <BaseNameInput base={base} onDone={() => setEditing(false)} />
              ) : (
                <>
                  <Link className="base-row__link" href={`/base/${base.id}`}>
                    <h3 className="base-name">{base.name}</h3>
                  </Link>
                  <span className="base-row__open">Open data</span>
                  {/* starred: the box joins the row's flow so the star can stay visible (airtable.com) */}
                  <div className={starred ? 'base-row__actions is-starred' : 'base-row__actions'}>
                    <BaseStarButton base={base} className="base-row__btn base-row__btn--star" />
                    <BaseMoreButton
                      base={base}
                      className="base-row__btn"
                      onRename={() => setEditing(true)}
                      onDelete={onDelete}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="base-list__cells">
            <div className="base-row__cell" role="cell">Opened {timeAgo(base.lastOpenedAt, now)}</div>
            <div className="base-row__cell" role="cell">{base.workspace.name}</div>
          </div>
        </div>
      </div>
    </div>
  );
}