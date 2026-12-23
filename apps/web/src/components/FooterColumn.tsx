'use client';

import { useState } from 'react';
import type { FooterColumnData } from './footerLinks';

// One footer column. Client component: "See more" / "Show less" keeps a bit of state (useState).
export function FooterColumn({ title, links, more = [] }: FooterColumnData) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? [...links, ...more] : links;

  return (
    <li>
      <p className="site-footer__text site-footer__column-title">{title}</p>
      <ul className="site-footer__column-links" aria-label={title}>
        {shown.map((label) => (
          <li key={label}>
            <a className="site-footer__link" href="#">
              <span className="site-footer__text">{label}</span>
            </a>
          </li>
        ))}
        {more.length > 0 && (
          <li>
            {/* the same button stays on the page in both states, so keyboard focus stays on it */}
            <button
              type="button"
              className="site-footer__link site-footer__toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
            >
              <span className="site-footer__text">{expanded ? 'Show less' : 'See more'}</span>
            </button>
          </li>
        )}
      </ul>
    </li>
  );
}