'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AirtableMark, AirtableWordmark } from './AirtableLogo';
import { Button } from './Button';

// The three menu items that open a dropdown. Lesson 8 makes them open; for now they only look clickable.
const DROPDOWNS = ['Platform', 'Solutions', 'Resources'];

// airtable.com's top menu. It sticks to the top, and after 16px of scrolling the "Airtable" wordmark collapses.
export function SiteHeader() {
  const sentinelRef = useRef<HTMLSpanElement>(null); // the invisible 1px marker above the header
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    // The browser tells us when the marker enters/leaves the screen; no scroll listener firing 60 times a second.
    // rootMargin 10px on top: the marker counts as "visible" for 10px longer, so it flips at 16px of scroll like Airtable.
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), {
      rootMargin: '10px 0px 0px 0px',
    });
    observer.observe(sentinel);
    return () => observer.disconnect(); // stop watching when the header unmounts
  }, []);

  return (
    <>
      <span ref={sentinelRef} className="site-header-sentinel" aria-hidden="true" />
      <header className="site-header">
        <nav className={stuck ? 'site-nav is-stuck' : 'site-nav'} aria-label="Main">
          <div className="site-nav__main">
            <Link href="/" className="site-brand">
              <span className="visually-hidden">Airtable home or view your bases</span>
              <span className="site-brand__mark">
                <AirtableMark />
              </span>
              <span className="site-brand__wordmark">
                <AirtableWordmark />
              </span>
            </Link>

            <div className="site-nav__items">
              {DROPDOWNS.map((label) => (
                <div key={label} className="site-nav__drawer">
                  <button type="button" className="site-nav__toggle" aria-haspopup="true" aria-expanded="false">
                    {label}
                    <ChevronIcon />
                  </button>
                </div>
              ))}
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
        </nav>
      </header>
    </>
  );
}

// Airtable's 12px chevron (drawn pointing down; CSS rotates it to point right while closed)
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