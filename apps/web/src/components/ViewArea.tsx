'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppIcon } from './AppIcon';
import { ViewMenu } from './ViewMenu';
import { ViewSidebar } from './ViewSidebar';

// How long the sidebar stays after the mouse leaves it while it only "peeks" (airtable.com: it started closing
// between 100 and 300ms after; we use 200)
const HIDE_DELAY = 200;

// Everything under the table tabs (lesson 30). Two rows:
// - top, 48px: the view header (☰ + "Grid view ⌄", 280 wide) and the toolbar next to it (lesson 31, empty for now);
// - below: the view sidebar (280 wide, or 0 when closed; the width slides in 0.2s) and the table's page (children).
// ☰ pins the sidebar open or closed. While it is closed, hovering ☰ opens it for a moment ("peek"), pushing the page
// over like the open state; leaving ☰ and the sidebar closes it again after HIDE_DELAY.
export function ViewArea({ children }: { children: React.ReactNode }) {
  const [pinned, setPinned] = useState(true);
  const [peek, setPeek] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const shown = pinned || peek;

  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);
  const nameRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuAt(null), []); // useCallback: usePopup's effect depends on it

  useEffect(() => () => window.clearTimeout(hideTimer.current), []); // no timer left running after the page closes

  function cancelHide() {
    window.clearTimeout(hideTimer.current);
  }
  function hideSoon() {
    cancelHide();
    hideTimer.current = window.setTimeout(() => setPeek(false), HIDE_DELAY);
  }
  function startPeek() {
    if (pinned) return;
    cancelHide();
    setPeek(true);
  }
  function leave() {
    if (!pinned) hideSoon();
  }

  function toggle() {
    if (pinned) {
      // airtable.com closes it a moment after the click, not at once: same as leaving a peek
      setPinned(false);
      setPeek(true);
      hideSoon();
    } else {
      cancelHide();
      setPinned(true);
      setPeek(false);
    }
  }

  function toggleMenu() {
    if (menuAt) return closeMenu();
    const r = nameRef.current!.getBoundingClientRect();
    setMenuAt({ top: r.bottom + 8, left: r.left });
  }

  return (
    <div className="view-area">
      <div className="view-bar">
        <div className="view-head">
          <button
            type="button"
            className="view-head__toggle"
            aria-label={pinned ? 'Close list of views' : 'Open list of views'}
            onClick={toggle}
            onMouseEnter={startPeek}
            onMouseLeave={leave}
          >
            <AppIcon name="List" size={16} />
          </button>
          {/* Views are not in the database yet (lesson 30b): one "Grid view" for every table */}
          <button
            ref={nameRef}
            type="button"
            className="view-head__name"
            aria-haspopup="true"
            aria-expanded={menuAt !== null}
            onClick={toggleMenu}
          >
            <AppIcon name="GridFeature" size={16} className="view-icon--grid" />
            <span className="view-head__label">Grid view</span>
            <AppIcon name="ChevronDown" size={16} />
          </button>
        </div>
        {/* Hide fields, Filter, Group, Sort, Color, … : lesson 31 */}
        <div className="view-toolbar" />
      </div>
      <div className="view-body">
        {/* inert while closed: its buttons and the search box can't be reached with Tab */}
        <nav
          className="view-nav"
          aria-label="Views"
          style={{ width: shown ? 280 : 0 }}
          inert={!shown}
          onMouseEnter={() => !pinned && cancelHide()}
          onMouseLeave={leave}
        >
          <ViewSidebar />
        </nav>
        <div className="view-content">{children}</div>
      </div>
      {menuAt && <ViewMenu at={menuAt} anchorRef={nameRef} onlyView onClose={closeMenu} />}
    </div>
  );
}