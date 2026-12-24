import type { BaseSummary } from '@airtable/contract';
import { timeAgo } from '@/lib/timeAgo';
import { AppIcon } from './AppIcon';
import { BaseIcon } from './BaseIcon';

// The list view: a header (Name | Last opened | Workspace) and one row per base. ARIA table roles like airtable.com.
export function BaseList({ bases, now }: { bases: BaseSummary[]; now: number }) {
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
          <div key={base.id} className="base-list__item">
            <div className="base-row">
              <div className="base-list__cols" role="row" aria-label={base.name}>
                <div className="base-row__name" role="rowheader">
                  <BaseIcon name={base.name} color={base.color} small />
                  <div className="base-row__title">
                    <a className="base-row__link" href="#">
                      <h3 className="base-name">{base.name}</h3>
                    </a>
                    <span className="base-row__open">Open data</span>
                    <div className="base-row__actions">
                      <button type="button" className="base-row__btn base-row__btn--star" aria-label="Click to add to starred">
                        <AppIcon name="Star" size={16} />
                      </button>
                      <button type="button" className="base-row__btn" aria-label="More actions" aria-haspopup="true" aria-expanded="false">
                        <AppIcon name="Overflow" size={16} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="base-list__cells">
                  <div className="base-row__cell" role="cell">Opened {timeAgo(base.lastOpenedAt, now)}</div>
                  <div className="base-row__cell" role="cell">{base.workspace.name}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}