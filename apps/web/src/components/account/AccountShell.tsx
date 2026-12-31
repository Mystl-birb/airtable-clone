import Link from 'next/link';
import type { CurrentUser } from '@/lib/session';
import { AccountMenu } from '@/components/home/AccountMenu';
import { AppIcon } from '@/components/ui/AppIcon';

// Lesson 19b: the account page's frame (measured, scratchpad acct19b/): a fixed 56px top bar (logo → Home, Help,
// the avatar with the same account menu as Home) and a fixed 300px sidebar. Only Overview exists; Referral credits
// and Recent activity are decorative (no hover, user's rule), and the workspace part is left out (user).
// class "app": the app's colour variables + button reset, like the base page's frame.
export function AccountShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return (
    <div className="app acct-page">
      <header className="acct-topbar">
        <Link className="acct-topbar__logo" href="/" aria-label="Go to homescreen">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to do */}
          <img src="/app/logo.svg" alt="" />
        </Link>
        <div className="acct-topbar__right">
          <span className="acct-topbar__help">
            <AppIcon name="Question" size={16} />
            <span>Help</span>
          </span>
          <AccountMenu user={user} />
        </div>
      </header>
      <nav className="acct-nav" aria-label="Account settings">
        <div className="acct-nav__heading">Account settings</div>
        <Link className="acct-nav__item is-current" href="/account" aria-current="page">
          Overview
        </Link>
        <span className="acct-nav__item">Referral credits</span>
        <span className="acct-nav__item">Recent activity</span>
      </nav>
      <main className="acct-main">{children}</main>
    </div>
  );
}