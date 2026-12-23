import Link from 'next/link';
import { AirtableMark } from './AirtableLogo';
import { FooterColumn } from './FooterColumn';
import { FOOTER_COLUMNS, PRIMARY_LINKS, SOCIAL_LINKS, UTILITY_LINKS } from './footerLinks';

// The marketing footer, copied from airtable.com. A server component; only the columns (See more) run in the browser.
export function SiteFooter({ season = false }: { season?: boolean }) {
  return (
    <footer className={season ? 'site-footer is-season' : 'site-footer'}>
      <div className="site-footer__wrap">
        <nav className="site-footer__nav" aria-label="Footer navigation">
          <div className="site-footer__logo">
            <Link className="site-footer__link" href="/">
              <AirtableMark season={season} />
              <span className="visually-hidden">Airtable home</span>
            </Link>
          </div>

          <div className="site-footer__primary">
            <ul aria-label="Footer navigation locations">
              {PRIMARY_LINKS.map((label) => (
                <li key={label}>
                  <a className="site-footer__link" href="#">
                    <span className="site-footer__text">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer__social">
            <ul aria-label="Footer social media icons">
              {SOCIAL_LINKS.map((social) => (
                <li key={social.name}>
                  <a className="site-footer__link" href="#">
                    <img src={social.icon} width={social.width} height={social.height} alt="" />
                    <span className="visually-hidden">{social.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer__separator" />

          <ul className="site-footer__columns" aria-label="Categories of links in the footer">
            {FOOTER_COLUMNS.map((column) => (
              <FooterColumn key={column.title} {...column} />
            ))}
          </ul>
        </nav>
      </div>

      <div className="site-footer__utility">
        <div className="site-footer__wrap">
          <div className="site-footer__utility-bar">
            <ul className="site-footer__utility-links" aria-label="Utility links">
              {UTILITY_LINKS.map((label) => (
                <li key={label}>
                  <a className="site-footer__link" href="#">
                    <span className="site-footer__text">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="site-footer__badges">
              <a className="site-footer__link" href="#">
                <img src="/footer/app-store.svg" width={97} height={33} alt="" />
                <span className="visually-hidden">Download on the App Store</span>
              </a>
              <a className="site-footer__link" href="#">
                <img src="/footer/google-play.svg" width={109} height={33} alt="" />
                <span className="visually-hidden">Get it on Google Play</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}