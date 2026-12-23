'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

// Grey "Home > Current page" bar that sticks under the header (CSS: position sticky).
// Like airtable.com it fades away while you scroll down and comes back as soon as you scroll up.
// 13c's Resources Hub will reuse it with another `current`.
export function Breadcrumb({ current }: { current: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY; // a plain variable: it changes on every scroll event but never needs a re-render

    function onScroll() {
      const y = window.scrollY;
      if (y === lastY) return;
      setHidden(y > lastY); // bigger than before = moving down = hide
      lastY = y;
    }

    // passive: we never call preventDefault, so the browser can scroll without waiting for us
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll); // cleanup when the page unmounts
  }, []);

  return (
    <div className={hidden ? 'breadcrumb-bar is-hidden' : 'breadcrumb-bar'}>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <ol className="breadcrumb__list">
          <li className="breadcrumb__item">
            <Link href="/" className="breadcrumb__link">
              Home
            </Link>
          </li>
          <li className="breadcrumb__item">
            <img className="breadcrumb__chevron" src="/breadcrumb/chevron.svg" width={12} height={12} alt="" />
            <span className="breadcrumb__link is-current" aria-current="page">
              {current}
            </span>
          </li>
        </ol>
      </nav>
    </div>
  );
}