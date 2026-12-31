import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import type { NavItem, NavLink, NavMenu, NavPanel } from './navMenus';
import Link from 'next/link';

// One dropdown panel (list column + promo column). Always rendered; CSS hides it until `open` adds .is-open,
// so the slide/fade transitions have a "before" state to animate from.
export function NavMenuPanel({ menu, open }: { menu: NavMenu; open: boolean }) {
  // 8b: which second-level panel is open inside this menu ('Templates', ...) or null
  const [openPanel, setOpenPanel] = useState<string | null>(null);

  // 8b: when the whole menu closes, forget the second level, so it starts closed next time.
  // Setting state while rendering is React's recommended way to "reset state when a prop changes".
  if (!open && openPanel !== null) setOpenPanel(null);

  const className = ['site-menu', open && 'is-open', openPanel && 'has-nested'].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <ul className="site-menu__list" onKeyDown={moveFocusWithArrows}>
        {menu.groups.map((group, i) => {
          const titleId = `nav-${menu.label}-${i}`;
          return (
            // --i tells the CSS this group's position, so each group slides in a little later than the last
            <li key={group.title} style={{ '--i': i } as CSSProperties}>
              <nav className="site-menu__group" aria-labelledby={titleId}>
                <div className="site-menu__group-title" id={titleId}>
                  <span className="site-menu__group-text">{group.title}</span>
                  <hr className="site-menu__separator" />
                </div>
                <ul className="site-menu__items">
                  {group.items.map((item) => (
                    <li key={item.title}>
                      {item.kind === 'link' ? (
                        <MenuLink item={item} />
                      ) : (
                        <NestedRow
                          item={item}
                          isOpen={openPanel === item.title}
                          onToggle={() => setOpenPanel(openPanel === item.title ? null : item.title)} // same row = close, other = switch
                          onClose={() => setOpenPanel(null)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            </li>
          );
        })}

        {/* The promo column is the last item, so it appears after the groups */}
        <li style={{ '--i': menu.groups.length } as CSSProperties}>
          <div className="site-menu__promo-drawer">
            <div className={`site-menu__promo site-menu__promo--${menu.promo.color}`}>
              <div className="site-menu__promo-intro">
                <div>
                  {menu.promo.eyebrow && <div className="site-menu__promo-eyebrow">{menu.promo.eyebrow}</div>}
                  <p className="site-menu__promo-heading">{menu.promo.heading}</p>
                </div>
                <div className="site-menu__promo-overview">
                  <p>{menu.promo.overview}</p>
                </div>
                <Button href={menu.promo.ctaHref ?? '#'} variant="secondary" nav>{menu.promo.cta}</Button>
              </div>
              <div>
                <img className="site-menu__promo-image" src={menu.promo.image.src} width={menu.promo.image.width} height={menu.promo.image.height} alt="" />
              </div>
            </div>
          </div>
        </li>
      </ul>
    </div>
  );
}

// Icon + title (+ optional "New" flag) + optional sub-text (shared by every row type)
function RowContent({ item }: { item: NavLink }) {
  return (
    <>
      {item.icon && (
        <span className="site-menu__icon">
          <img src={item.icon} alt="" />
        </span>
      )}
      <span className="site-menu__title-wrap">
        <span className="site-menu__title">
          {item.title}
          {item.badge && <span className="site-menu__flag">{item.badge}</span>}
        </span>
        {item.sub && <span className="site-menu__sub">{item.sub}</span>}
        {item.srSub && <span className="visually-hidden">{item.srSub}</span>}
      </span>
    </>
  );
}

function MenuLink({ item }: { item: NavLink }) {
  // Rows without sub-text centre their icon vertically (Airtable's "center" variant)
  return (
    <Link href={item.href ?? '#'} className={item.sub ? 'site-menu__link' : 'site-menu__link site-menu__link--center'}>
      <RowContent item={item} />
    </Link>
  );
}

// 8b: a row with › that opens its second-level panel
type NestedRowProps = { item: NavItem; isOpen: boolean; onToggle: () => void; onClose: () => void };

function NestedRow({ item, isOpen, onToggle, onClose }: NestedRowProps) {
  return (
    <div className={isOpen ? 'site-menu__nested is-active' : 'site-menu__nested'}>
      <button type="button" className="site-menu__nested-toggle" aria-expanded={isOpen} onClick={onToggle}>
        <span className="site-menu__nested-body">
          <RowContent item={item} />
        </span>
        <svg width="12" height="12" shapeRendering="geometricPrecision" className="site-menu__nested-chevron" aria-hidden="true">
          <path fill="currentColor" fillRule="evenodd" d="M8.399 4.399a.85.85 0 1 1 1.202 1.202l-3 3a.85.85 0 0 1-1.202 0l-3-3a.85.85 0 1 1 1.202-1.202L6 6.798z" />
        </svg>
      </button>
      {item.panel && <SubPanel panel={item.panel} open={isOpen} onClose={onClose} />}
    </div>
  );
}

// 8b: the second level, shown in the promo column's place, with a round close button
function SubPanel({ panel, open, onClose }: { panel: NavPanel; open: boolean; onClose: () => void }) {
  return (
    <div className={open ? 'site-menu__sub-panel is-open' : 'site-menu__sub-panel'}>
      <div className="site-menu__sub-scroll">
        <ul className="site-menu__sub-list">
          <li>
            <nav className="site-menu__group" aria-label={panel.title}>
              <div className="site-menu__group-title">
                <span className="site-menu__group-text">{panel.title}</span>
                <hr className="site-menu__separator" />
              </div>
              <ul className="site-menu__items">
                {panel.items.map((link) => (
                  <li key={link.title}>
                    <MenuLink item={link} />
                  </li>
                ))}
                {panel.seeAll && (
                  <li>
                    <a href="#" className="site-menu__link site-menu__link--center site-menu__link--see-all">
                      <span className="site-menu__title-wrap">
                        <span className="site-menu__title">
                          {panel.seeAll}
                          <span className="site-menu__arrow">
                            <ArrowIcon />
                          </span>
                        </span>
                      </span>
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </li>
        </ul>
      </div>
      <div className="site-menu__sub-close-wrap">
        <button type="button" className="site-menu__sub-close" title="Close menu" aria-label="Close menu" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}

// Airtable's "See all →" arrow (16×13)
function ArrowIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="13" fill="none" viewBox="0 0 16 13" aria-hidden="true">
      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m10 1.5 5 5-5 5" />
      <path stroke="currentColor" strokeLinecap="round" strokeWidth="2" d="M15 6.5H1" />
    </svg>
  );
}

// Airtable's 12px grey X for the round close button
function CloseIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="none" viewBox="0 0 12 12" aria-hidden="true">
      <path
        fill="#9297A0"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M11.829 1.835a.59.59 0 0 0-.01-.83L10.997.18a.58.58 0 0 0-.831-.009L6 4.336 1.835.171a.59.59 0 0 0-.83.01l-.825.823a.58.58 0 0 0-.009.831L4.336 6 .171 10.165a.59.59 0 0 0 .01.83l.823.825a.58.58 0 0 0 .831.009L6 7.664l4.165 4.165a.59.59 0 0 0 .83-.01l.825-.823a.58.58 0 0 0 .009-.831L7.664 6z"
      />
    </svg>
  );
}

// ↓ / ↑ move focus to the next / previous visible link or button in the panel, like airtable.com
function moveFocusWithArrows(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  // skip rows inside closed second-level panels (they are visibility: hidden and can't take focus)
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a, button')).filter(
    (el) => getComputedStyle(el).visibility === 'visible',
  );
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (index === -1) return;
  e.preventDefault(); // stop the page from scrolling
  const next = e.key === 'ArrowDown' ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0);
  items[next].focus();
}