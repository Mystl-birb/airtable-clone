import Link from 'next/link';
import type { CurrentUser } from '@/lib/session';
import { AppIcon } from './AppIcon';
import { AccountMenu } from './AccountMenu';

type Props = { user: CurrentUser; collapsed: boolean; onToggleSidebar: () => void };

// 56px bar: burger + logo | search (centred) | What's new, Help, bell, avatar menu.
// Search is lesson 25; What's new, Help and the bell are decorative.
export function AppTopBar({ user, collapsed, onToggleSidebar }: Props) {
  return (
    <header className="app-topbar">
      <nav className="app-topbar__nav">
        <div className="app-topbar__left">
          <button
            type="button"
            className="app-topbar__burger"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggleSidebar}
          >
            <AppIcon name="List" />
          </button>
          <Link className="app-topbar__logo" href="/" aria-label="Airtable home">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to do */}
            <img src="/app/logo.svg" alt="" />
          </Link>
        </div>

        <button type="button" className="app-search">
          <AppIcon name="MagnifyingGlass" size={16} />
          <span className="app-search__text">Search...</span>
          <span className="app-search__keys">ctrl K</span>
        </button>

        <div className="app-topbar__right">
          <button type="button" className="app-topbar__pill">
            <AppIcon name="Gift" size={16} />
            <span>What&apos;s new</span>
          </button>
          <button type="button" className="app-topbar__pill app-topbar__pill--help">
            <AppIcon name="Question" size={16} />
            <span>Help</span>
          </button>
          <button type="button" className="app-bell" aria-label="No unseen notifications">
            <span className="app-bell__circle">
              <AppIcon name="Bell" size={16} />
            </span>
          </button>
          <AccountMenu user={user} />
        </div>
      </nav>
    </header>
  );
}