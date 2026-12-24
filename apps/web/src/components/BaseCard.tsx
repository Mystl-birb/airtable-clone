import type { BaseSummary } from '@airtable/contract';
import { timeAgo } from '@/lib/timeAgo';
import { AppIcon } from './AppIcon';
import { BaseIcon } from './BaseIcon';

// One base in the grid view. Hover look (bigger shadow, ☆ and ⋯ appear, "Open data") is all CSS.
// The name link covers the whole card (CSS ::after); it goes nowhere until the base page (lesson 28).
// ☆ is lesson 23, ⋯ is lessons 22/24: decorative for now.
export function BaseCard({ base, now }: { base: BaseSummary; now: number }) {
  return (
    <div className="base-card" role="region" aria-label={base.name}>
      <div className="base-card__inner">
        <div className="base-card__icon-box">
          <BaseIcon name={base.name} color={base.color} />
        </div>
        <div className="base-card__body">
          <div className="base-card__name-row">
            <a className="base-card__link" href="#">
              <h3 className="base-name">{base.name}</h3>
            </a>
            <div className="base-card__actions">
              <button type="button" className="base-card__btn" aria-label="Click to add to starred">
                <AppIcon name="Star" size={16} />
              </button>
              <button type="button" className="base-card__btn" aria-label="More actions" aria-haspopup="true" aria-expanded="false">
                <AppIcon name="Overflow" size={16} />
              </button>
            </div>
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