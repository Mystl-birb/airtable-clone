import Link from 'next/link';
import type { CurrentUser } from '@/lib/session';
import { AppIcon } from '@/components/ui/AppIcon';

// The 56px column on the left of the base page. Top: the Airtable mark (= "Back to home": on hover it shrinks
// and a white circle with ← covers it) and Omni. Bottom: Canvas, Help, AI credits, notifications, account.
// Only "Back to home" works; the rest is decorative (Omni = the chatbot, lessons 57-62).
// Tooltips are plain CSS (.rail-tip shows on :hover / :focus-visible); aria-hidden because every button already
// has its name in aria-label, so a screen reader would read it twice.
export function BaseRail({ user }: { user: CurrentUser }) {
  const initial = (user.name || user.email).charAt(0).toUpperCase();

  return (
    <aside className="base-rail">
      <div className="base-rail__top">
        <Link className="base-rail__home has-tip" href="/" aria-label="Back to home">
          <span className="base-rail__mark">
            <AppIcon name="AirtableMark" size={24} />
          </span>
          <span className="base-rail__back">
            <AppIcon name="ArrowLeftSmall" size={12} />
          </span>
          <span className="rail-tip" aria-hidden="true">Back to home</span>
        </Link>
        <button type="button" className="base-rail__omni has-tip" aria-label="Open Omni">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to do */}
          <img src="/app/omni.svg" alt="" width={28} height={28} />
          <span className="rail-tip" aria-hidden="true">Open Omni</span>
        </button>
      </div>

      <div className="base-rail__bottom">
        <a className="base-rail__btn base-rail__btn--canvas has-tip" href="#" aria-label="Open Canvas">
          <AppIcon name="Palette" size={16} />
          <span className="rail-tip" aria-hidden="true">Open Canvas</span>
        </a>
        <button type="button" className="base-rail__btn has-tip" aria-label="Help menu">
          <AppIcon name="Question" size={16} />
          <span className="rail-tip" aria-hidden="true">Help</span>
        </button>
        <button type="button" className="base-rail__btn has-tip" aria-label="AI credits">
          <AppIcon name="Coins" size={16} />
          <span className="rail-tip" aria-hidden="true">AI credits</span>
        </button>
        <button type="button" className="base-rail__btn has-tip" aria-label="No unseen notifications">
          <AppIcon name="Bell" size={16} />
          <span className="rail-tip" aria-hidden="true">Notifications</span>
        </button>
        {/* the Home avatar's look (lesson 19); its menu is not built here yet */}
        <button type="button" className="app-avatar base-rail__avatar has-tip" aria-label="Account">
          <span className="app-avatar__icon">{initial}</span>
          <span className="rail-tip" aria-hidden="true">Account</span>
        </button>
      </div>
    </aside>
  );
}