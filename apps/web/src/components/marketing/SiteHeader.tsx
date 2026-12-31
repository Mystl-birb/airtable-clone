'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { AirtableMark, AirtableWordmark } from './AirtableLogo';
import { Button } from '@/components/ui/Button';
import { NavMenuPanel } from './NavMenuPanel';
import { NAV_MENUS } from './navMenus';

// airtable.com's top menu. Sticks to the top; the wordmark collapses after 16px of scroll or when a menu opens.
export function SiteHeader({ season = false }: { season?: boolean }) {
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const headerRef = useRef<HTMLElement>(null); // 8a
  const mainRef = useRef<HTMLDivElement>(null); // 8a: the logo + items block (its width = panel width)
  const toggleRefs = useRef<Record<string, HTMLButtonElement | null>>({}); // 8a: to give focus back on Esc
  const [stuck, setStuck] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null); // 8a: 'Platform' | 'Solutions' | 'Resources' | null

  // Lesson 7: flip `stuck` when the invisible marker leaves the screen (16px of scroll)
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), {
      rootMargin: '10px 0px 0px 0px',
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // 8a: keep --mainNavWidth equal to the logo + items block, like Airtable. The panel uses it as its width,
  // and it follows the wordmark collapsing (ResizeObserver fires whenever the element changes size).
  useEffect(() => {
    const main = mainRef.current;
    const header = headerRef.current;
    if (!main || !header) return;
    const observer = new ResizeObserver(() => {
      header.style.setProperty('--mainNavWidth', `${main.getBoundingClientRect().width}px`);
    });
    observer.observe(main);
    return () => observer.disconnect();
  }, []);

  // 8a: Esc closes the open menu and puts focus back on its button (only listens while a menu is open)
  useEffect(() => {
    if (!openMenu) return;
    const current = openMenu;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      toggleRefs.current[current]?.focus();
      setOpenMenu(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openMenu]);

  // 13a/13b: a click on any link in the header (menu rows, logo, Sign up, Log in...) closes an open menu.
  // Needed because the header is in the layout, so it stays on screen (with its state) when Next swaps the page
  // below it. One listener on the whole <nav> catches clicks from every link inside it (the click "bubbles" up).
  function closeOnLinkClick(e: MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('a')) setOpenMenu(null);
  }

  const collapsed = stuck || openMenu !== null; // 8a: an open menu also collapses the wordmark

  return (
    <>
      <span ref={sentinelRef} className="site-header-sentinel" aria-hidden="true" />
      <header ref={headerRef} className={season ? 'site-header is-season' : 'site-header'}>
        <nav className={collapsed ? 'site-nav is-stuck' : 'site-nav'} aria-label="Main" onClick={closeOnLinkClick}>
          <div ref={mainRef} className="site-nav__main">
            <Link href="/" className="site-brand">
              <span className="visually-hidden">Airtable home or view your bases</span>
              <span className="site-brand__mark">
                <AirtableMark season={season} />
              </span>
              <span className="site-brand__wordmark">
                <AirtableWordmark season={season} />
              </span>
            </Link>

            <div className="site-nav__items">
              {NAV_MENUS.map((menu) => {
                const isOpen = openMenu === menu.label;
                return (
                  <div key={menu.label} className={isOpen ? 'site-nav__drawer is-active' : 'site-nav__drawer'}>
                    <button
                      ref={(el) => {
                        toggleRefs.current[menu.label] = el;
                      }}
                      type="button"
                      className="site-nav__toggle"
                      aria-haspopup="true"
                      aria-expanded={isOpen}
                      onClick={() => setOpenMenu(isOpen ? null : menu.label)} // same one = close, other = switch
                    >
                      {menu.label}
                      <ChevronIcon />
                    </button>
                    <NavMenuPanel menu={menu} open={isOpen} />
                  </div>
                );
              })}
              {/* Decorative links (not on our roadmap): visible, do nothing */}
              <a href="#" className="site-nav__link">Enterprise</a>
              <a href="#" className="site-nav__link">Pricing</a>
              <a href="#" className="site-nav__link site-nav__whatsnew" aria-label="What’s new">
                <span className="site-nav__whatsnew-label" data-label="What’s new">What’s new</span>
              </a>
            </div>
          </div>

          <div className="site-nav__actions">
            <Button href="#" variant="secondary" nav>Book Demo</Button>
            <Button href="/signup" nav>Sign up for free</Button>
            <Link href="/login" className="site-nav__link">Log in</Link>
          </div>

          {/* 8a: the dimmed page behind an open menu. Clicking it = clicking outside = close. */}
          <span className={openMenu ? 'site-nav__overlay is-active' : 'site-nav__overlay'} onClick={() => setOpenMenu(null)} aria-hidden="true" />
        </nav>
      </header>
    </>
  );
}

// Airtable's 12px chevron (drawn pointing down; CSS rotates it right while closed, back down when open)
function ChevronIcon() {
  return (
    <svg width="12" height="12" shapeRendering="geometricPrecision" className="site-nav__chevron" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M8.399 4.399a.85.85 0 1 1 1.202 1.202l-3 3a.85.85 0 0 1-1.202 0l-3-3a.85.85 0 1 1 1.202-1.202L6 6.798z"
      />
    </svg>
  );
}