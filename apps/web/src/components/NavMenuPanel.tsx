import type { CSSProperties, KeyboardEvent } from 'react';
import { Button } from './Button';
import type { NavItem, NavMenu } from './navMenus';

// One dropdown panel (list column + promo column). Always rendered; CSS hides it until `open` adds .is-open,
// so the slide/fade transitions have a "before" state to animate from.
export function NavMenuPanel({ menu, open }: { menu: NavMenu; open: boolean }) {
  return (
    <div className={open ? 'site-menu is-open' : 'site-menu'}>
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
                    <li key={item.title}>{item.kind === 'link' ? <MenuLink item={item} /> : <NestedRow item={item} />}</li>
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
                <Button href="#" variant="secondary" nav>{menu.promo.cta}</Button>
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

// Title + optional sub-text, with an optional icon on the left (shared by both row types)
function RowContent({ item }: { item: NavItem }) {
  return (
    <>
      {item.icon && (
        <span className="site-menu__icon">
          <img src={item.icon} alt="" />
        </span>
      )}
      <span className="site-menu__title-wrap">
        <span className="site-menu__title">{item.title}</span>
        {item.sub && <span className="site-menu__sub">{item.sub}</span>}
      </span>
    </>
  );
}

function MenuLink({ item }: { item: NavItem }) {
  return (
    <a href="#" className="site-menu__link">
      <RowContent item={item} />
    </a>
  );
}

// A row with › that opens a second level. Lesson 8b gives it a click handler.
function NestedRow({ item }: { item: NavItem }) {
  return (
    <div className="site-menu__nested">
      <button type="button" className="site-menu__nested-toggle">
        <span className="site-menu__nested-body">
          <RowContent item={item} />
        </span>
        <svg width="12" height="12" shapeRendering="geometricPrecision" className="site-menu__nested-chevron" aria-hidden="true">
          <path fill="currentColor" fillRule="evenodd" d="M8.399 4.399a.85.85 0 1 1 1.202 1.202l-3 3a.85.85 0 0 1-1.202 0l-3-3a.85.85 0 1 1 1.202-1.202L6 6.798z" />
        </svg>
      </button>
    </div>
  );
}

// ↓ / ↑ move focus to the next / previous link or button in the panel, like airtable.com
function moveFocusWithArrows(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a, button'));
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (index === -1) return;
  e.preventDefault(); // stop the page from scrolling
  const next = e.key === 'ArrowDown' ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0);
  items[next].focus();
}